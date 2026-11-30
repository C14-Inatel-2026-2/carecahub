import { Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useGet } from "@/api";
import { writer } from "@/api/writer";
import { Button } from "@/components/ui/button";
import { isMockAPIEnabled } from "@/mocks/config";
import { mockStudents } from "@/mocks/users";
import { CreateGroupDialog } from "@/modules/groups/dialogs/create-group-dialog";
import { canPromoteGroupLeader } from "@/modules/groups/group-permissions";
import { ProjectCard } from "@/modules/projects/components/project-card";
import { appRoutes, profileRoute } from "@/router/routes";
import { useUser } from "@/stores/use-user";
import type { Group } from "@/types/group";
import { MyProjectSkeleton } from "./components/my-project-skeleton";
import { UserCard } from "./components/user-card";
import { InviteUserDialog } from "./dialogs/invite-user-dialog";
import { RepositoryDialog } from "./dialogs/repository-dialog";
import { GitHubIcon } from "@/components/icons";

export function MyProjectPage() {
  const navigate = useNavigate();
  const user = useUser((state) => state.user);
  const setUser = useUser((state) => state.setUser);
  const {
    data: group,
    isLoading,
    mutate,
  } = useGet("/groups/:id", user?.groupId);

  if (isMockAPIEnabled) return <MockMyProjectPage />;
  if (isLoading) {
    return <MyProjectSkeleton />;
  }

  async function promote(selectedGroup: Group, leaderId: string) {
    const result = await writer("PATCH /groups/:id/leader", {
      params: { id: selectedGroup.id },
      body: { leaderId },
      onSuccessMessage: "Novo líder definido",
    });
    if (result.ok) void mutate();
  }

  async function removeRepository(repositoryId: string) {
    const result = await writer("DELETE /repositories/:id", {
      params: { id: repositoryId },
      onSuccessMessage: "Repositório removido",
    });
    if (result.ok) void mutate();
  }

  async function removeMember(selectedGroup: Group, userId: string) {
    const result = await writer("DELETE /groups/:id/users/:userId", {
      params: { id: selectedGroup.id, userId },
      onSuccessMessage: "Membro removido",
    });
    if (result.ok) void mutate();
    return result.ok;
  }

  async function leaveGroup(selectedGroup: Group) {
    const result = await writer("DELETE /groups/:id/leave", {
      params: { id: selectedGroup.id },
      onSuccessMessage: "Você saiu do grupo",
    });
    if (result.ok && user) {
      setUser({ ...user, groupId: undefined });
    }
    return result.ok;
  }

  return (
    <section className="flex w-full flex-1 flex-col">
      <div className="sticky top-0 z-10 bg-card px-4 py-5 md:px-6 lg:px-8">
        <h1 className="text-lg font-medium">Meu Projeto</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Gerencie seu projeto no CarecaHub.
        </p>
      </div>
      <div className="px-4 py-5 md:px-6 lg:px-8">
        {!group ? (
          <div className="flex flex-col items-center gap-4 py-16">
            <p>Você ainda não participa de um grupo.</p>
            <CreateGroupDialog
              onCreated={(createdGroup) => {
                if (user) setUser({ ...user, groupId: createdGroup.id });
              }}
            />
          </div>
        ) : (
          <>
            <h2 className="text-lg font-medium">{group.friendlyId}</h2>
            <div className="mt-4 grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.members.map((member) => (
                <UserCard
                  key={member.id}
                  user={member}
                  isCurrentUser={member.id === user?.id}
                  isGroupLeader={member.id === group.leaderId}
                  onViewProfile={
                    member.githubName
                      ? () =>
                          navigate(profileRoute(member.githubName as string), {
                            state: { user: member },
                          })
                      : undefined
                  }
                  onPromote={
                    user &&
                    member.id !== group.leaderId &&
                    canPromoteGroupLeader(user, group)
                      ? () => void promote(group, member.id)
                      : undefined
                  }
                  onRemove={
                    user?.id === group.leaderId && member.id !== user.id
                      ? () => removeMember(group, member.id)
                      : undefined
                  }
                  onLeave={
                    member.id === user?.id ? () => leaveGroup(group) : undefined
                  }
                  leaveDeletesGroup={group.members.length === 1}
                />
              ))}
              {group.members.length < 6 && group.leaderId === user?.id && (
                <InviteUserDialog />
              )}
            </div>

            <div className="mt-4">
              {group.project ? (
                <div className="flex flex-col md:flex-row gap-5">
                  <div className="max-w-xl">
                    <ProjectCard group={group} project={group.project} />
                  </div>
                  <div className="h-fit w-full rounded-lg border bg-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-medium">Repositórios do projeto</h3>
                      {(group.project.repositoryType === "multirepo" ||
                        group.project.repositories.length === 0) && (
                        <RepositoryDialog
                          group={group}
                          onSaved={() => void mutate()}
                        />
                      )}
                    </div>
                    <div className="mt-4 grid gap-2">
                      {group.project.repositories.map((repository) => (
                        <div
                          key={repository.id}
                          className="flex overflow-hidden flex-wrap items-center justify-between gap-3"
                        >
                          <a
                            className="flex min-w-0 items-center gap-3 text-sm text-muted-foreground hover:text-foreground hover:underline"
                            href={repository.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <GitHubIcon className="size-5" />
                            <span className="truncate">{repository.url}</span>
                          </a>
                          {repository.githubIntegrated === false && (
                            <span className="text-sm text-muted-foreground">Integração pendente</span>
                          )}
                          <div className="flex gap-2">
                            <RepositoryDialog
                              group={group}
                              repository={repository}
                              onSaved={() => void mutate()}
                            />
                            {(user?.role === "admin" ||
                              user?.id === group.leaderId) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => removeRepository(repository.id)}
                              >
                                <Trash2 /> Excluir
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                      {group.project.repositories.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                          Nenhum repositório cadastrado.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 py-16">
                  <p>O grupo ainda não possui projeto cadastrado.</p>
                  <Button
                    variant="highlight"
                    type="button"
                    onClick={() => navigate(appRoutes.createMyProject)}
                  >
                    <Plus /> Criar projeto
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function MockMyProjectPage() {
  const navigate = useNavigate();
  const mockUsersSlice = mockStudents.slice(0, 5);
  return (
    <section className="flex w-full flex-1 flex-col px-4 py-5 md:px-6 lg:px-8">
      <h1 className="text-lg font-medium">Meu Projeto</h1>
      <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {mockUsersSlice.map((mockUser, index) => (
          <UserCard
            key={mockUser.id}
            user={mockUser}
            isCurrentUser={index === 0}
            isGroupLeader={index === 0}
            onViewProfile={
              mockUser.githubName
                ? () => navigate(profileRoute(mockUser.githubName as string))
                : undefined
            }
          />
        ))}
      </div>
      <Button
        className="mt-8 w-fit"
        type="button"
        onClick={() => navigate(appRoutes.createMyProject)}
      >
        <Plus /> Criar projeto
      </Button>
    </section>
  );
}
