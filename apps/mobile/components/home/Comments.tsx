import React, { useEffect, useRef, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import type { Comment, FeedItem } from "@cosmic-dolphin/api-client";
import { useAuth } from "@/contexts/AuthContext";
import { MobileAPI } from "@/lib/mobile-api";
import { nextReadingSequence } from "@/lib/reading-sequence";
import { CommentRows, commentCount } from "@/components/CommentRows";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { Notice } from "@/components/ui/Notice";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import { CONTROL_SCALE } from "@/components/ui/theme";

/** The conversation about one story, read when it opens. The owning Home is keyed by account. */
export function HomeComments({ item, visible, onClose, onCount, offline, anchor }: { item: FeedItem; visible: boolean; onClose: () => void; onCount: (count: number, seq: number) => void; offline: boolean; anchor?: React.RefObject<View | null> }) {
  const { user } = useAuth();
  const [comments, setComments] = useState<Comment[]>();
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [postError, setPostError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const told = useRef(onCount);
  told.current = onCount;
  const id = item.bookmark!.id;
  const count = comments ? commentCount(comments) : item.bookmark?.commentCount ?? 0;
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setFailed(false);
    const seq = nextReadingSequence();
    void MobileAPI.comments(id, user?.id).then(result => { if (active) { setComments(result.comments); told.current(commentCount(result.comments), seq); } }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, user?.id, revision, visible]);
  // A separate leaf fences posting completions after close/unmount, too.
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const post = async () => {
    if (!body.trim() || posting || offline || !user) return;
    setPosting(true); setPostError(undefined);
    try { await MobileAPI.comment(id, body.trim(), user.id); if (alive.current) { setBody(""); setRevision(n => n + 1); } }
    catch { if (alive.current) setPostError("Couldn't post that comment. Try again."); }
    finally { if (alive.current) setPosting(false); }
  };
  const composer = offline ? <Copy tone="secondary">{"You're offline. Connect to post a comment."}</Copy> : <>
    <TextField label="Your comment" placeholder="Add a comment" multiline value={body} error={postError} onChangeText={text => { setBody(text); setPostError(undefined); }} />
    <Button variant="primary" loading={posting} disabled={!body.trim()} onPress={() => { void post(); }}>Post comment</Button>
  </>;
  // Large text makes a pinned composer taller than the sheet's room for the comments, so there it follows them.
  const { fontScale } = useWindowDimensions();
  const follows = Platform.OS === "ios" && fontScale > CONTROL_SCALE;
  return <Sheet title={count === 0 ? "Comments" : `${count} ${count === 1 ? "comment" : "comments"}`} visible={visible} onClose={onClose} busy={posting} anchor={anchor}
    footer={follows ? undefined : composer}>
    <Copy tone="secondary" lines={2}>{item.bookmark?.title}</Copy>
    {failed ? <Notice tone="error" action="Try again" onAction={() => setRevision(n => n + 1)}>{"Comments couldn't load."}</Notice>
      : !comments ? <Skeleton kind="text" count={3} />
        : !comments.length ? <Copy tone="tertiary">No comments yet.</Copy> : null}
    {comments?.length ? <CommentRows comments={comments} /> : null}
    {follows ? composer : null}
  </Sheet>;
}
