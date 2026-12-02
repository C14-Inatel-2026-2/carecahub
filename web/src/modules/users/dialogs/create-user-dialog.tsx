import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { writer } from "@/api/writer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { createUserSchema, type UserRole } from "@/types/user";
import { UserFormDialog } from "./user-form-dialog";

export function CreateUserDialog({
  requesterRole,
  onCreated,
}: {
  requesterRole: UserRole;
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const createsStudentOnly =
    requesterRole === "teacher" || requesterRole === "mentor";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="highlight" type="button" />}>
        <Plus />
        {createsStudentOnly ? "Novo aluno" : "Novo usuário"}
      </DialogTrigger>
      <UserFormDialog
        title={createsStudentOnly ? "Novo aluno" : "Criar usuário"}
        description={
          createsStudentOnly
            ? "Adicione um aluno com turma, matrícula, e-mail e senha."
            : "Adicione uma conta com matrícula, e-mail e senha."
        }
        submitLabel={createsStudentOnly ? "Criar aluno" : undefined}
        requesterRole={requesterRole}
        onSubmit={async (values) => {
          const payload = createUserSchema.safeParse(values);
          if (!payload.success) return payload.error.issues[0]?.message;

          const result = await writer("POST /users", {
            body: payload.data,
            silent: true,
          });
          if (!result.ok)
            return result.error.friendlyMessage ?? result.error.message;

          toast.success(createsStudentOnly ? "Aluno criado" : "Usuário criado");
          setOpen(false);
          onCreated();
          return undefined;
        }}
      />
    </Dialog>
  );
}
