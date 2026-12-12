import {ChevronDown} from "lucide-react";
import {useLocale} from "@/components/providers/locale-provider";
import {Button} from "@/components/ui/button";
import {DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import type {Project} from "@/lib/domain/project-archive";
import type {useProjectVisibility} from "./use-project-visibility";

/** "All projects" is checked while every project shows; choosing it shows all from a partial view, or hides all. */
export function ProjectFilterMenu({projects, filter, onToggle, onToggleAll}: {
  projects: Project[]; filter: ReturnType<typeof useProjectVisibility>; onToggle: (id: string) => void; onToggleAll: () => void;
}) {
  const {t} = useLocale();
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="outline" size="sm">
      {t("显示的项目")}{filter.hiddenCount > 0 && <span className="rounded-full bg-accent px-1.5">{filter.visible.size}/{projects.length}</span>}<ChevronDown/>
    </Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuCheckboxItem checked={filter.hiddenCount === 0} onSelect={event => event.preventDefault()} onCheckedChange={onToggleAll}>{t("全部项目")}</DropdownMenuCheckboxItem>
      <DropdownMenuSeparator/>
      {projects.map(project => <DropdownMenuCheckboxItem key={project.id} checked={filter.visible.has(project.id)}
        onSelect={event => event.preventDefault()} onCheckedChange={() => onToggle(project.id)}>
        <span className="daily-dot" style={{background:project.color}}/>{t(project.name)}
      </DropdownMenuCheckboxItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}
