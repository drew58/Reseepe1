import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, Send, Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

type CommentRow = {
  id: string;
  recipe_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profile?: { display_name: string | null; username: string | null; avatar_url: string | null };
};

interface Props {
  recipeId: string | null;
  onClose: () => void;
  bottomOffset?: number;
}

const timeAgo = (iso: string) => {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

const CommentsSheet = ({ recipeId, onClose, bottomOffset = 0 }: Props) => {
  const { user, loading: authLoading, getCurrentUser } = useAuth();
  const navigate = useNavigate();
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const realtimeDeletedCommentIds = useRef(new Set<string>());

  const open = !!recipeId;

  useEffect(() => {
    if (!recipeId) {
      setComments([]);
      return;
    }
    let cancelled = false;
    realtimeDeletedCommentIds.current.clear();
    setComments([]);
    setLoading(true);
    (async () => {
      const { data, error } = await supabase
        .from("comments")
        .select("*")
        .eq("recipe_id", recipeId)
        .order("created_at", { ascending: true });
      if (error) {
        if (!cancelled) {
          toast.error(error.message);
          setLoading(false);
        }
        return;
      }
      const rows = (data || []) as CommentRow[];
      // hydrate profiles
      const ids = Array.from(new Set(rows.map((r) => r.user_id)));
      if (ids.length) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("user_id,display_name,username,avatar_url")
          .in("user_id", ids);
        const map = new Map((profs || []).map((p: any) => [p.user_id, p]));
        rows.forEach((r) => (r.profile = map.get(r.user_id)));
      }
      if (cancelled) return;
      setComments((previous) => {
        const merged = new Map(
          rows
            .filter((row) => !realtimeDeletedCommentIds.current.has(row.id))
            .map((row) => [row.id, row]),
        );
        previous
          .filter((row) => !realtimeDeletedCommentIds.current.has(row.id))
          .forEach((row) => merged.set(row.id, row));
        return Array.from(merged.values()).sort(
          (left, right) => +new Date(left.created_at) - +new Date(right.created_at),
        );
      });
      setLoading(false);
      setTimeout(() => listRef.current?.scrollTo({ top: 99999 }), 50);
    })();

    const ch = supabase
      .channel(`comments-${recipeId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "comments", filter: `recipe_id=eq.${recipeId}` },
        async (payload) => {
          const row = payload.new as CommentRow;
          realtimeDeletedCommentIds.current.delete(row.id);
          const { data: prof } = await supabase
            .from("profiles")
            .select("user_id,display_name,username,avatar_url")
            .eq("user_id", row.user_id)
            .maybeSingle();
          if (cancelled || realtimeDeletedCommentIds.current.has(row.id)) return;
          row.profile = prof as any;
          setComments((prev) => {
            if (prev.find((c) => c.id === row.id)) return prev;
            return [...prev, row];
          });
          setTimeout(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 50);
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "comments", filter: `recipe_id=eq.${recipeId}` },
        (payload) => {
          const commentId = (payload.old as any).id as string;
          realtimeDeletedCommentIds.current.add(commentId);
          setComments((prev) => prev.filter((comment) => comment.id !== commentId));
        }
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [recipeId]);

  const send = async () => {
    if (authLoading) return;
    const currentUser = user ?? await getCurrentUser();
    if (!currentUser) {
      navigate("/auth");
      return;
    }
    const content = text.trim();
    if (!content || !recipeId) return;
    setSending(true);
    const { data, error } = await (supabase as any).from("comments").insert({ recipe_id: recipeId, user_id: currentUser.id, content }).select("*").single();
    if (error) toast.error(error.message);
    else {
      const row = data as CommentRow;
      const { data: prof } = await supabase.from("profiles").select("user_id,display_name,username,avatar_url").eq("user_id", currentUser.id).maybeSingle();
      row.profile = prof as any;
      realtimeDeletedCommentIds.current.delete(row.id);
      setComments((prev) => (prev.find((c) => c.id === row.id) ? prev : [...prev, row]));
      setText("");
      setTimeout(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 50);
    }
    setSending(false);
  };

  const remove = async (id: string) => {
    const row = comments.find((c) => c.id === id);
    realtimeDeletedCommentIds.current.add(id);
    setComments((prev) => prev.filter((c) => c.id !== id));
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      realtimeDeletedCommentIds.current.delete(id);
      if (row) setComments((prev) => [...prev, row].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)));
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] bg-foreground/50 flex items-end justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="fixed left-0 right-0 bottom-0 mx-auto w-full max-w-lg bg-card rounded-t-3xl flex flex-col overflow-hidden"
            style={{
              bottom: `${bottomOffset}px`,
              height: `min(75dvh, calc(100dvh - ${bottomOffset}px))`,
            }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
              <h3 className="font-bold text-foreground">Comments {comments.length > 0 && <span className="text-muted-foreground font-normal">· {comments.length}</span>}</h3>
              <button onClick={onClose} className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center">
                <X className="w-4 h-4 text-foreground" />
              </button>
            </div>

            <div ref={listRef} className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
              {loading ? (
                <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
              ) : comments.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-10">Be the first to comment</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex gap-3">
                    {c.profile?.avatar_url ? (
                      <img src={c.profile.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-primary/20 flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-foreground">{c.profile?.display_name || c.profile?.username || "User"}</p>
                        <span className="text-[10px] text-muted-foreground">{timeAgo(c.created_at)}</span>
                      </div>
                      <p className="text-sm text-foreground mt-0.5 break-words">{c.content}</p>
                    </div>
                    {user?.id === c.user_id && (
                      <button onClick={() => remove(c.id)} className="text-muted-foreground hover:text-destructive p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="px-4 py-3 border-t border-border/50 flex items-center gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                onFocus={() => setTimeout(() => listRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 300)}
                placeholder={user ? "Add a comment..." : "Sign in to comment"}
                disabled={!user}
                className="flex-1 bg-secondary rounded-full px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                onClick={send}
                disabled={!text.trim() || sending}
                className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default CommentsSheet;
