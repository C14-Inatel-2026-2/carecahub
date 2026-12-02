import { Search, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGet, useList } from "@/api";
import { type ColumnDef, DataTable } from "@/components/data-table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { isMockAPIEnabled } from "@/mocks/config";
import { mockUsers } from "@/mocks/users";
import { profileRoute } from "@/router/routes";
import { useUser } from "@/stores/use-user";
import type { PaginateParams } from "@/types/api";
import type { ClassroomOption } from "@/types/classroom";
import type { User } from "@/types/user";
import { UserAnalyticsCards } from "./components/user-analytics-cards";
import { CreateUserDialog } from "./dialogs/create-user-dialog";
import { useUserAnalytics } from "./use-user-analytics";
import { UserActions } from "./user-actions";
import { userColumns } from "./user-columns";

const USERS_TABLE_HEADER_HEIGHT = 40;
const USERS_TABLE_FOOTER_HEIGHT = 64;
const USERS_TABLE_ROW_HEIGHT = 52;

export function getUsersTablePageSize(availableHeight: number) {
  return Math.max(
    1,
    Math.floor(
      (availableHeight -
        USERS_TABLE_HEADER_HEIGHT -
        USERS_TABLE_FOOTER_HEIGHT) /
        USERS_TABLE_ROW_HEIGHT,
    ),
  );
}

export function formatClassroomFilterLabel(
  classroomId: string | null | undefined,
  classrooms: ClassroomOption[],
) {
  if (!classroomId || classroomId === "all") return "Todas as turmas";
  const classroom = classrooms.find(({ id }) => id === classroomId);
  return classroom
    ? `${classroom.name} · ${classroom.semester}`
    : "Todas as turmas";
}

export function UsersPage() {
  const navigate = useNavigate();
  const user = useUser((state) => state.user);
  const isAdmin = user?.role === "admin";
  const [classroomId, setClassroomId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [pagination, setPagination] = useState<PaginateParams>({
    skip: 0,
    take: 10,
  });
  const tableAreaRef = useRef<HTMLDivElement>(null);
  const { data: classrooms = [] } = useGet("/classrooms/registration-options");

  const getVisibleRoles = (role: User["role"] | undefined) => {
    switch (role) {
      case "admin":
        return ["admin", "teacher", "mentor", "student"];
      case "teacher":
        return ["student"];
      case "mentor":
        return ["student"];
      default:
        return [];
    }
  };

  const {
    data: apiUsers,
    totalCount: apiTotalCount,
    isLoading: isLoadingApiUsers,
    mutate,
  } = useList({
    endpoint: "/users",
    params: {
      ...pagination,
      search: search || undefined,
      roles: getVisibleRoles(user?.role),
      classroomId: classroomId === "all" ? undefined : classroomId,
    },
    disabled: isMockAPIEnabled || !user || user.role === "student",
  });

  const {
    data: userAnalytics,
    error: userAnalyticsError,
    isLoading: isLoadingUserAnalytics,
    mutate: mutateUserAnalytics,
  } = useUserAnalytics(
    isAdmin,
    classroomId === "all" ? undefined : classroomId,
  );

  const mockFilteredUsers = mockUsers.filter((mockUser) => {
    const matchesRole = getVisibleRoles(user?.role).includes(mockUser.role);
    const matchesClassroom =
      classroomId === "all" ||
      ("classroomId" in mockUser && mockUser.classroomId === classroomId);
    const query = search.toLocaleLowerCase();
    const matchesSearch = [mockUser.name, mockUser.email, mockUser.role].some(
      (value) => value.toLocaleLowerCase().includes(query),
    );

    return matchesRole && matchesClassroom && matchesSearch;
  });
  const users = isMockAPIEnabled
    ? mockFilteredUsers.slice(
        pagination.skip,
        (pagination.skip ?? 0) + (pagination.take ?? 10),
      )
    : apiUsers;
  const totalCount = isMockAPIEnabled
    ? mockFilteredUsers.length
    : apiTotalCount;
  const isLoadingUsers = isMockAPIEnabled ? false : isLoadingApiUsers;
  const refreshUsers = () => {
    if (!isMockAPIEnabled) void mutate();
    if (isAdmin) void mutateUserAnalytics();
  };

  useEffect(() => {
    const tableArea = tableAreaRef.current;
    if (!tableArea) return;

    const updatePageSize = () => {
      const nextTake = getUsersTablePageSize(tableArea.clientHeight);
      setPagination((current) => {
        const currentTake = current.take ?? 10;
        if (currentTake === nextTake) return current;

        return {
          ...current,
          take: nextTake,
          skip: Math.floor((current.skip ?? 0) / nextTake) * nextTake,
        };
      });
    };

    updatePageSize();
    const observer = new ResizeObserver(updatePageSize);
    observer.observe(tableArea);
    return () => observer.disconnect();
  }, []);

  const updateSearch = (value: string) => {
    setSearch(value);
    setPagination((current) => ({ ...current, skip: 0 }));
  };

  const updateClassroom = (value: string | null) => {
    setClassroomId(value ?? "all");
    setPagination((current) => ({ ...current, skip: 0 }));
  };

  const columns: ColumnDef<User>[] = [
    ...userColumns.slice(0, 2),
    {
      header: "Matrícula",
      accessorKey: "registration",
      sortable: true,
      cell: (listedUser) => (
        <span className="font-medium text-foreground">
          {listedUser.registration || "—"}
        </span>
      ),
    },
    {
      header: "Turma",
      accessorKey: "classroomId",
      sortable: true,
      cell: (listedUser) => (
        <span className="font-medium text-foreground">
          {listedUser.classroomId
            ? formatClassroomFilterLabel(listedUser.classroomId, classrooms)
            : "—"}
        </span>
      ),
    },
    ...userColumns.slice(2),
    {
      header: "Ações",
      accessorKey: "actions",
      sortable: false,
      className: "w-20 text-right",
      cell: (listedUser) =>
        user?.role === "admin" && (
          <UserActions
            user={listedUser}
            label="usuário"
            requesterRole={user.role}
            onUpdated={refreshUsers}
          />
        ),
    },
  ];

  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div className="shrink-0 bg-card gap-4 px-4 py-5 md:px-6 lg:px-8">
        <div className="flex flex-row justify-between w-full items-center gap-2 sm:w-auto">
          <div>
            <h1 className="text-lg font-medium">
              {user?.role === "admin" ? "Usuários" : "Alunos"}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Gerencie {user?.role === "admin" ? "os usuários" : "os alunos"}{" "}
              com acesso ao CarecaHub.
            </p>
          </div>
          {(user?.role === "admin" ||
            user?.role === "teacher" ||
            user?.role === "mentor") && (
            <CreateUserDialog
              requesterRole={user.role}
              onCreated={refreshUsers}
            />
          )}
        </div>

        <label htmlFor="users-search" className="relative mt-6 block max-w-md">
          <span className="sr-only">Buscar usuários</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-icon-muted" />
          <Input
            id="users-search"
            value={search}
            onChange={(event) => updateSearch(event.target.value)}
            className="pl-8"
            placeholder="Buscar usuários…"
          />
        </label>
        <Select value={classroomId} onValueChange={updateClassroom}>
          <SelectTrigger className="mt-3 max-w-md">
            <SelectValue>
              {(value) => formatClassroomFilterLabel(value, classrooms)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as turmas</SelectItem>
            {classrooms.map((classroom) => (
              <SelectItem key={classroom.id} value={classroom.id}>
                {classroom.name} · {classroom.semester}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-4 py-5 md:px-6 lg:px-8">
        {isAdmin && (
          <UserAnalyticsCards
            data={userAnalytics}
            error={userAnalyticsError}
            isLoading={isLoadingUserAnalytics}
            onRetry={() => void mutateUserAnalytics()}
          />
        )}

        <div
          ref={tableAreaRef}
          className={cn("flex min-h-0 flex-1", isAdmin ? "mt-5" : "")}
          aria-busy={isLoadingUsers}
        >
          <DataTable
            data={users}
            columns={columns}
            isLoading={isLoadingUsers}
            loadingRowCount={pagination.take}
            searchValue={search}
            onSearchChange={updateSearch}
            onRowClick={(listedUser) => {
              if (listedUser.githubName) {
                navigate(profileRoute(listedUser.githubName), {
                  state: { user: listedUser },
                });
              }
            }}
            searchFunction={(listedUser, term) => {
              const query = term.toLocaleLowerCase();
              return [listedUser.name, listedUser.email, listedUser.role].some(
                (value) => value.toLocaleLowerCase().includes(query),
              );
            }}
            emptyStateIcon={<Users className="size-8 text-icon-muted" />}
            emptyStateTitle={
              search ? "Nenhum usuário encontrado" : "Nenhum usuário"
            }
            emptyStateDescription={
              search
                ? "Tente outro nome, e-mail ou função."
                : "Crie a primeira conta de usuário."
            }
            className="h-full w-full"
            pagination={{
              totalCount,
              params: pagination,
              setParams: setPagination,
              fitToContainer: true,
            }}
          />
        </div>
      </div>
    </section>
  );
}
