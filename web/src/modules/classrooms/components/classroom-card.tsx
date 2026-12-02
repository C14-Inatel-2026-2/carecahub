import {
  Boxes,
  ClipboardList,
  GitCommitHorizontal,
  GraduationCap,
  User,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { classroomDetailsRoute } from "@/router/routes";
import type { Classroom } from "@/types/classroom";

export function ClassroomCard({ classroom }: { classroom: Classroom }) {
  return (
    <Link to={classroomDetailsRoute(classroom.id)}>
      <div className="h-full flex flex-col p-5 gap-2 bg-card rounded-sm border shadow-lg/40 shadow-foreground/10 border border-border/70">
        <div className="flex flex-row items-center gap-4">
          <GraduationCap className="size-8 text-highlight-soft-foreground" />
          {classroom.name} · {classroom.semester}
        </div>
        <div className="flex flex-col gap-2.5 justify-start py-3">
          <div className="grid grid-cols-2 gap-5 text-sm">
            <div className="flex flex-row gap-2 items-center justify-start">
              <User className="size-6 text-icon-muted" />
              <span>{classroom.studentsCount} alunos</span>
            </div>
            <div className="flex flex-row gap-2 items-center justify-start">
              <Users className="size-6 text-icon-muted" />
              <span>{classroom.groupsCount} grupos</span>
            </div>
            <div className="flex flex-row gap-2 items-center justify-start">
              <Boxes className="size-6 text-icon-muted" />
              <span>{classroom.projectsCount} projetos</span>
            </div>
            <div className="flex flex-row gap-2 items-center justify-start">
              <ClipboardList className="size-6 text-icon-muted" />
              <span>{classroom.deliveryRate}% entregas</span>
            </div>
            <div className="flex flex-row gap-2 items-center justify-start">
              <GitCommitHorizontal className="size-6 text-icon-muted" />
              <span>{classroom.commitsCount} commits</span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
