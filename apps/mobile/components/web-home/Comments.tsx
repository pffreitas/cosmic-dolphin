import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { Comment, FeedItem } from "@cosmic-dolphin/api-client";
import { space } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { MobileAPI } from "@/lib/mobile-api";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { Notice } from "@/components/ui/Notice";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import { useTheme } from "@/components/ui/theme";
import { relativeTime } from "./data";

/** The conversation about one story, read when it opens. The owning Home is keyed by account. */
export function HomeComments({ item, visible, onClose, offline, anchor }: { item: FeedItem; visible: boolean; onClose: () => void; offline: boolean; anchor?: React.RefObject<View | null> }) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const [comments, setComments] = useState<Comment[]>();
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [postError, setPostError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const id = item.bookmark!.id;
  const count = comments ? comments.filter(comment => !comment.isDeleted).length : item.bookmark?.commentCount ?? 0;
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setFailed(false);
    void MobileAPI.comments(id, user?.id).then(result => { if (active) setComments(result.comments); }, () => { if (active) setFailed(true); });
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
  return <Sheet title={count === 0 ? "Comments" : `${count} ${count === 1 ? "comment" : "comments"}`} visible={visible} onClose={onClose} busy={posting} anchor={anchor}
    footer={offline ? <Copy tone="secondary">{"You're offline. Connect to post a comment."}</Copy> : <>
      <TextField label="Your comment" placeholder="Add a comment" multiline value={body} error={postError} onChangeText={text => { setBody(text); setPostError(undefined); }} />
      <Button variant="primary" loading={posting} disabled={!body.trim()} onPress={() => { void post(); }}>Post comment</Button>
    </>}>
    <Copy tone="secondary" lines={2}>{item.bookmark?.title}</Copy>
    {failed ? <Notice tone="error" action="Try again" onAction={() => setRevision(n => n + 1)}>{"Comments couldn't load."}</Notice>
      : !comments ? <Skeleton kind="text" count={3} />
        : !comments.length ? <Copy tone="tertiary">No comments yet.</Copy> : null}
    {comments?.length ? <View>
      {comments.map((comment, index) => <View key={comment.id} style={{ flexDirection: "row", gap: space.s3, paddingVertical: 14, marginLeft: comment.parentId ? 40 : 0, borderBottomWidth: index === comments.length - 1 ? 0 : 1, borderColor: colors.border }}>
        {comment.isDeleted ? <Copy tone="tertiary">Comment deleted</Copy> : <>
          <Avatar name={author(comment)} uri={comment.author?.pictureUrl} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space.s2 }}><Copy strong>{author(comment)}</Copy><Copy role="meta" tone="tertiary">{relativeTime(comment.createdAt)}{comment.isEdited ? " · edited" : ""}</Copy></View>
            <Copy tone="secondary">{comment.body}</Copy>
          </View>
        </>}
      </View>)}
    </View> : null}
  </Sheet>;
}
const author = (comment: Comment) => comment.author?.name || (comment.author?.handle ? `@${comment.author.handle}` : "Someone");
