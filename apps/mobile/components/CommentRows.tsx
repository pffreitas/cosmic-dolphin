import React from "react";
import { View } from "react-native";
import type { Comment } from "@cosmic-dolphin/api-client";
import { space } from "@/constants/theme";
import { Avatar } from "./ui/Avatar";
import { Copy } from "./ui/Copy";
import { useTheme } from "./ui/theme";
import { relativeTime } from "./web-home/data";

const author = (comment: Comment) => comment.author?.name || (comment.author?.handle ? `@${comment.author.handle}` : "Someone");

/** A conversation in order. A reply sits under what it answers. */
export function CommentRows({ comments }: { comments: Comment[] }) {
  const { colors } = useTheme();
  return <View>
    {comments.map((comment, index) => <View key={comment.id} style={{ flexDirection: "row", gap: space.s3, paddingVertical: 14, marginLeft: comment.parentId ? 40 : 0, borderBottomWidth: index === comments.length - 1 ? 0 : 1, borderColor: colors.border }}>
      {comment.isDeleted ? <Copy tone="tertiary">Comment deleted</Copy> : <>
        <Avatar name={author(comment)} uri={comment.author?.pictureUrl} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space.s2 }}><Copy strong>{author(comment)}</Copy><Copy role="meta" tone="tertiary">{relativeTime(comment.createdAt)}{comment.isEdited ? " · edited" : ""}</Copy></View>
          <Copy tone="secondary">{comment.body}</Copy>
        </View>
      </>}
    </View>)}
  </View>;
}

/** What the count beside the comment icon says. */
export const commentCount = (comments: Comment[]) => comments.filter(comment => !comment.isDeleted).length;
