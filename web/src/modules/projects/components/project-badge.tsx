import { Badge } from "@/components/ui/badge";
import { getBadgeClassNamesByProjectTag } from "@/lib/badges";
import { cn } from "@/lib/utils";
import { type ProjectTag, projectTagLabels } from "@/types/project";

export function ProjectBadge({ tag }: { tag: ProjectTag }) {
  return (
    <Badge
      className={cn("mx-auto rounded-sm", getBadgeClassNamesByProjectTag(tag))}
      variant="default"
    >
      {projectTagLabels[tag]}
    </Badge>
  );
}
