import { Plus } from "lucide-react";
import { useState } from "react";
import { useList } from "@/api";
import { writer } from "@/api/writer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ClassroomCard } from './components/classroom-card'

export function ClassroomsPage() {
  const {
    data: classrooms,
    isLoading,
    mutate,
  } = useList({ endpoint: "/classrooms", params: { skip: 0, take: 100 } });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [semester, setSemester] = useState("2026.2");
  async function create() {
    const result = await writer("POST /classrooms", {
      body: { name, semester },
      silent: true,
    });
    if (result.ok) {
      setOpen(false);
      setName("");
      await mutate();
    }
  }
  return (
    <section className="w-full px-4 py-5 md:px-6 lg:px-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-medium">Turmas</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Acompanhe as turmas e os indicadores do semestre.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <Button variant="highlight" type="button">
                <Plus />
                Cadastrar turma
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cadastrar turma</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4">
              <div className="flex flex-col gap-2">
                <p className="font-semibold">Nome da Turma</p>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="A"
                />
              </div>
              <div className="flex flex-col gap-2">
                <p className="font-semibold">Semestre</p>
                <Input
                  value={semester}
                  onChange={(event) => setSemester(event.target.value)}
                  placeholder="2026.2"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={create}
                disabled={!name || !/^\d{4}\.[12]$/.test(semester)}
              >
                Cadastrar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </header>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (
          classrooms.map((classroom) => (
            <ClassroomCard key={classroom.id} classroom={classroom} />
          ))
        )}
      </div>
    </section>
  );
}
