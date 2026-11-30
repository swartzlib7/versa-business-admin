/**
 * Postgres path for projects, tasks and products: they are executive_project (task lines) and
 * production_product rows in `record`. The old dedicated tables went in 1.0.37 (migration 0029).
 */
import type { Product, Project, Task } from '@/lib/data/types';
import type {
  CreateProductInput,
  CreateProjectInput,
  CreateTaskInput,
  ProjectFilters,
  TaskFilters,
  UpdateProductInput,
  UpdateProjectInput,
  UpdateTaskInput,
} from '@/lib/data/adapter';
import {
  createRecordDb,
  getRecordDb,
  listRecordsDb,
  updateRecordDb,
} from '@/lib/db/records-store';
import {
  instanceToProduct,
  instanceToProject,
  PRODUCT_PARENT,
  PROJECT_PARENT,
  productCreatePayload,
  productUpdatePayload,
  projectCreatePayload,
  projectUpdatePayload,
  taskLineData,
  writeTaskLines,
} from '@/lib/records/zone-core-bridge';
import {
  assertParent,
  projectTaskLines,
  tasksFromProject,
} from '@/lib/records/project-task-lines';
import type { RecordInstance } from '@/lib/fixtures/record-instances';

function applyProjectFilters(rows: Project[], filters?: ProjectFilters): Project[] {
  let next = rows;
  if (filters?.status) next = next.filter((row) => row.status === filters.status);
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    next = next.filter(
      (row) => row.name.toLowerCase().includes(q) || row.description.toLowerCase().includes(q),
    );
  }
  return next;
}

function applyTaskFilters(rows: Task[], filters?: TaskFilters): Task[] {
  let next = rows;
  if (filters?.status) next = next.filter((row) => row.status === filters.status);
  if (filters?.projectId) next = next.filter((row) => row.projectId === filters.projectId);
  if (filters?.priority) next = next.filter((row) => row.priority === filters.priority);
  if (filters?.assignee) {
    next = next.filter(
      (row) => row.assigneeUserId === filters.assignee || row.assigneeName === filters.assignee,
    );
  }
  if (filters?.overdue) {
    const today = new Date().toISOString().slice(0, 10);
    next = next.filter((row) => row.dueDate !== '' && row.dueDate < today && row.status !== 'done');
  }
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    next = next.filter(
      (row) => row.title.toLowerCase().includes(q) || row.description.toLowerCase().includes(q),
    );
  }
  return next;
}

async function projectRows(): Promise<RecordInstance[]> {
  return listRecordsDb(PROJECT_PARENT);
}

export async function listPgProjects(filters?: ProjectFilters): Promise<Project[]> {
  const rows = await projectRows();
  return applyProjectFilters(
    rows.map((inst) => instanceToProject(inst, projectTaskLines(inst).length)),
    filters,
  );
}

export async function getPgProject(id: string): Promise<Project | null> {
  const inst = await getRecordDb(id);
  if (!inst || inst.type_api_name !== PROJECT_PARENT.type_api_name) return null;
  return {
    ...instanceToProject(inst, projectTaskLines(inst).length),
    tasks: tasksFromProject(inst),
  };
}

export async function createPgProject(input: CreateProjectInput): Promise<Project> {
  const packed = projectCreatePayload(input);
  const result = await createRecordDb({ ...PROJECT_PARENT, ...packed });
  if (!result.ok) throw new Error(`VALIDATION: ${result.message}`);
  return instanceToProject(result.instance, 0);
}

export async function updatePgProject(
  id: string,
  input: UpdateProjectInput,
): Promise<Project | null> {
  const inst = await getRecordDb(id);
  if (!inst || inst.type_api_name !== PROJECT_PARENT.type_api_name) return null;
  const packed = projectUpdatePayload(inst, input);
  const result = await updateRecordDb(id, packed);
  if (!result.ok) return null;
  return instanceToProject(result.instance, projectTaskLines(result.instance).length);
}

export async function listPgTasks(filters?: TaskFilters): Promise<Task[]> {
  const rows = await projectRows();
  return applyTaskFilters(rows.flatMap((project) => tasksFromProject(project)), filters);
}

async function findPgTaskProject(taskId: string): Promise<RecordInstance | null> {
  const rows = await projectRows();
  return rows.find((project) => projectTaskLines(project).some((line) => line.id === taskId)) ?? null;
}

export async function getPgTask(id: string): Promise<Task | null> {
  const project = await findPgTaskProject(id);
  if (!project) return null;
  return tasksFromProject(project).find((task) => task.id === id) ?? null;
}

export async function createPgTask(input: CreateTaskInput): Promise<Task> {
  if (!input.projectId) throw new Error('VALIDATION: projectId is required');
  const project = await getRecordDb(input.projectId);
  if (!project || project.type_api_name !== PROJECT_PARENT.type_api_name) {
    throw new Error('VALIDATION: projectId does not reference an existing project');
  }
  const lines = projectTaskLines(project);
  const id = `task-${Date.now().toString(36)}-${lines.length + 1}`;
  const data = taskLineData({ ...input, status: input.status ?? 'todo', parentId: input.parentId ?? '' });
  if (!data.task_title) throw new Error('VALIDATION: title is required');
  const next = [...lines, { id, data }];
  assertParent(next, id, data.task_parent_id || '');
  const result = await updateRecordDb(project.id, { lines: writeTaskLines(project, next) });
  if (!result.ok) throw new Error(`VALIDATION: ${result.message}`);
  return tasksFromProject(result.instance).find((task) => task.id === id)!;
}

export async function updatePgTask(id: string, input: UpdateTaskInput): Promise<Task | null> {
  const project = await findPgTaskProject(id);
  if (!project) return null;
  const lines = projectTaskLines(project);
  const current = lines.find((line) => line.id === id);
  if (!current) return null;
  const data = taskLineData(input, current.data);
  const next = lines.map((line) => (line.id === id ? { ...line, data } : line));
  assertParent(next, id, data.task_parent_id || '');
  const result = await updateRecordDb(project.id, { lines: writeTaskLines(project, next) });
  if (!result.ok) return null;
  return tasksFromProject(result.instance).find((task) => task.id === id) ?? null;
}

export async function listPgProducts(): Promise<Product[]> {
  const rows = await listRecordsDb(PRODUCT_PARENT);
  return rows.map(instanceToProduct);
}

export async function getPgProduct(id: string): Promise<Product | null> {
  const inst = await getRecordDb(id);
  if (!inst || inst.type_api_name !== PRODUCT_PARENT.type_api_name) return null;
  return instanceToProduct(inst);
}

export async function createPgProduct(input: CreateProductInput): Promise<Product> {
  const packed = productCreatePayload(input);
  const result = await createRecordDb({ ...PRODUCT_PARENT, ...packed });
  if (!result.ok) throw new Error(`VALIDATION: ${result.message}`);
  return instanceToProduct(result.instance);
}

export async function updatePgProduct(
  id: string,
  input: UpdateProductInput,
): Promise<Product | null> {
  const inst = await getRecordDb(id);
  if (!inst || inst.type_api_name !== PRODUCT_PARENT.type_api_name) return null;
  const packed = productUpdatePayload(inst, input);
  const result = await updateRecordDb(id, packed);
  if (!result.ok) return null;
  return instanceToProduct(result.instance);
}
