import { Clock, EllipsisVertical, User, UserStar, Users } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getFriendlyDate } from "@/lib/utils";
import { ChangeGroupLeaderDialog } from "@/modules/groups/dialogs/change-group-leader-dialog";
import type { Group } from "@/types/group";
import { GroupBadge } from "./group-badge";

export function GroupCard({
  group,
  showOptions = false,
  onLeaderChange,
}: {
  group: Group;
  showOptions?: boolean;
  onLeaderChange?: (leaderId: string) => Promise<boolean>;
}) {
  return (
    <div className="h-full flex flex-col p-5 gap-2 bg-card rounded-sm border shadow-lg/40 shadow-foreground/10 border border-border/70">
      <div className="mt-2 flex w-full items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {group.tags &&
            group.tags.map((tag) => <GroupBadge key={tag} tag={tag} />)}
        </div>
        {showOptions && onLeaderChange && (
          <GroupCardOptions group={group} onLeaderChange={onLeaderChange} />
        )}
      </div>

      <div className="flex flex-row items-center justify-between gap-4 mt-2">
        <div className="flex flex-row items-center gap-4">
          <Users className="size-8 text-highlight-soft-foreground" />
          <span>{group.friendlyId}</span>
        </div>
        <div className="flex flex-row gap-2 justify-start items-center text-muted-foreground">
          <Clock className="size-4" />
          <span className="text-xs">
            Ultima atualização{" "}
            {getFriendlyDate(new Date(group.updatedAt), "dd/mm/yyyy - hh:mm")}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 justify-start py-3">
        <span className="text-foreground text-sm">Membros</span>
        <div className="grid grid-flow-col grid-cols-2 grid-rows-3 gap-x-4 gap-y-2.5">
          {group.members.map((member) => (
            <div
              key={member.id}
              className="flex min-w-0 flex-row items-center justify-start gap-2 text-muted-foreground"
            >
              {member.gitHubDetails?.avatarUrl ? (
                <img
                  src={member.gitHubDetails.avatarUrl}
                  alt={member.name}
                  className="size-5 shrink-0 rounded-full"
                />
              ) : (
                <User className="size-5 shrink-0" />
              )}
              <span className="truncate text-xs">{member.name}</span>
              {group.leaderId === member.id && (
                <Badge className="ml-1 text-xs bg-highlight-soft text-highlight-soft-foreground">
                  Líder
                </Badge>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function GroupCardOptions({
  group,
  onLeaderChange,
}: {
  group: Group;
  onLeaderChange: (leaderId: string) => Promise<boolean>;
}) {
  const [changeLeaderOpen, setChangeLeaderOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Opções do grupo ${group.friendlyId}`}
            />
          }
        >
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem
            className="gap-2"
            onClick={() => setChangeLeaderOpen(true)}
          >
            <UserStar />
            Alterar líder
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangeGroupLeaderDialog
        group={group}
        open={changeLeaderOpen}
        onOpenChange={setChangeLeaderOpen}
        onLeaderChange={onLeaderChange}
      />
    </>
  );
}
