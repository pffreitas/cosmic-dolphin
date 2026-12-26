import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { Comment } from "@cosmic-dolphin/api-client";
import { CommentRows, commentCount } from "@/components/CommentRows";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { Notice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import { space } from "@/constants/theme";
import { MobileAPI } from "@/lib/mobile-api";

/** The conversation at the end of a saved page. The page keys this by account and save. */
export function DetailComments({ id, accountId, onCount }: { id: string; accountId?: string; onCount: (count: number) => void }) {
  const [comments, setComments] = useState<Comment[]>();
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [postError, setPostError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const count = useRef(onCount);
  count.current = onCount;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let current = true;
    setFailed(false);
    void MobileAPI.comments(id, accountId).then(
      result => { if (current) { setComments(result.comments); count.current(commentCount(result.comments)); } },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [id, accountId, revision]);
  const post = async () => {
    if (!accountId || !body.trim() || posting) return;
    setPosting(true); setPostError(undefined);
    try {
      await MobileAPI.comment(id, body.trim(), accountId);
      if (alive.current) { setBody(""); setRevision(n => n + 1); }
    } catch {
      if (alive.current) setPostError("Couldn't post that comment. Try again.");
    } finally {
      if (alive.current) setPosting(false);
    }
  };
  return <View accessibilityLabel="Comments" style={{ gap: space.s4 }}>
    <Copy role="title3" heading>Comments</Copy>
    {failed ? <Notice tone="error" action="Try again" onAction={() => setRevision(n => n + 1)}>{"Comments couldn't load."}</Notice>
      : !comments ? <Skeleton kind="text" />
        : !comments.length ? <Copy tone="tertiary">No comments yet.</Copy> : null}
    {comments?.length ? <CommentRows comments={comments} /> : null}
    {accountId ? <View style={{ gap: space.s3, alignItems: "flex-start" }}>
      <View style={{ alignSelf: "stretch" }}>
        <TextField label="Your comment" placeholder="Add a comment" hint="Anyone who can see this save can read it." multiline value={body} error={postError}
          onChangeText={text => { setBody(text); setPostError(undefined); }} />
      </View>
      <Button loading={posting} disabled={!body.trim()} onPress={() => { void post(); }}>Post comment</Button>
    </View> : <Copy role="meta" tone="secondary">Sign in to comment.</Copy>}
  </View>;
}
