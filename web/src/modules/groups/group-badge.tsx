import { Badge } from "@/components/ui/badge";
import { getBadgeClassNamesByGroupTag } from "@/lib/badges";
import { cn } from "@/lib/utils";
import { type GroupTag, groupTagLabels } from "@/types/group";

export function GroupBadge({ tag }: { tag: GroupTag }) {
  return (
    <Badge
      className={cn("mx-auto rounded-sm", getBadgeClassNamesByGroupTag(tag))}
      variant="default"
    >
      {groupTagLabels[tag]}
    </Badge>
  );
}
