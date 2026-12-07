import type { AgentActivityItem, AgentActivityState } from './activityMonitor';
import type { ExecutionStage } from '../types/harness';

export type VisualStatusKind = 'draft' | 'in_progress' | 'in_review' | 'completed' | 'error';

export function mapActivityStateToVisualStatus(
  state: AgentActivityState
): VisualStatusKind {
  switch (state) {
    case 'completed':
      return 'completed';
    case 'working_in_tab':
    case 'running_cli':
      return 'in_progress';
    case 'ready_to_send':
      return 'in_review';
    case 'error':
      return 'error';
    case 'standby':
    case 'queued':
    case 'skipped':
    default:
      return 'draft';
  }
}

export interface CanvasNodeRect {
  id: string;
  kind: 'trigger' | 'agent' | 'deliverable';
  x: number;
  y: number;
  width: number;
  height: number;
  stageIndex: number;
  visualStatus: VisualStatusKind;
  item?: AgentActivityItem;
}

export interface SubNodeCircle {
  id: string;
  parentNodeId: string;
  cx: number;
  cy: number;
  radius: number;
  label: string;
  sublabel: string;
  providerId: string;
  connectorPath: string;
  portX: number;
  portY: number;
}

export interface FlowEdge {
  id: string;
  fromId: string;
  toId: string;
  path: string;
  status: 'idle' | 'active' | 'completed';
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface WorkflowCanvasGraph {
  width: number;
  height: number;
  nodes: CanvasNodeRect[];
  subNodes: SubNodeCircle[];
  edges: FlowEdge[];
}

export function buildBezierPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): string {
  const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function buildSubConnectorPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): string {
  const dy = Math.max(24, Math.abs(y2 - y1) * 0.55);
  return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
}

export interface BuildWorkflowGraphInput {
  stages: ExecutionStage[];
  items: AgentActivityItem[];
  runState: 'idle' | 'active' | 'completed' | 'stopped' | 'error';
  /** Optional status override per agentId (e.g., derived from Review Board tasks when idle). */
  agentStatusOverrides?: Record<string, VisualStatusKind>;
  /** Whether to generate hanging circular sub-nodes below agent cards. Defaults to false (model badge is embedded inside the agent card). */
  includeSubNodes?: boolean;
}

export interface ReviewTaskProgressSummary {
  completedCount: number;
  inReviewCount: number;
  inProgressCount: number;
  draftCount: number;
  totalCount: number;
  progressPercent: number;
  overallStatus: VisualStatusKind;
  agentStatusByName: Record<string, VisualStatusKind>;
}

export function deriveReviewTaskProgress(
  tasks: Array<{
    status: 'draft' | 'in_progress' | 'in_review' | 'completed';
    assignedAgentName: string;
  }>
): ReviewTaskProgressSummary {
  const totalCount = tasks.length;
  let completedCount = 0;
  let inReviewCount = 0;
  let inProgressCount = 0;
  let draftCount = 0;

  const grouped = new Map<string, Set<VisualStatusKind>>();

  for (const task of tasks) {
    if (task.status === 'completed') completedCount += 1;
    else if (task.status === 'in_review') inReviewCount += 1;
    else if (task.status === 'in_progress') inProgressCount += 1;
    else draftCount += 1;

    const key = task.assignedAgentName.trim().toLowerCase();
    const set = grouped.get(key) ?? new Set<VisualStatusKind>();
    set.add(task.status);
    grouped.set(key, set);
  }

  const agentStatusByName: Record<string, VisualStatusKind> = {};
  for (const [nameKey, statuses] of grouped.entries()) {
    if (statuses.has('in_progress')) {
      agentStatusByName[nameKey] = 'in_progress';
    } else if (statuses.has('in_review')) {
      agentStatusByName[nameKey] = 'in_review';
    } else if (statuses.has('completed') && !statuses.has('draft')) {
      agentStatusByName[nameKey] = 'completed';
    } else if (statuses.has('completed')) {
      agentStatusByName[nameKey] = 'in_progress';
    } else {
      agentStatusByName[nameKey] = 'draft';
    }
  }

  const progressPercent =
    totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  let overallStatus: VisualStatusKind = 'draft';
  if (totalCount > 0 && completedCount === totalCount) {
    overallStatus = 'completed';
  } else if (inProgressCount > 0) {
    overallStatus = 'in_progress';
  } else if (inReviewCount > 0) {
    overallStatus = 'in_review';
  } else if (completedCount > 0) {
    overallStatus = 'in_progress';
  }

  return {
    completedCount,
    inReviewCount,
    inProgressCount,
    draftCount,
    totalCount,
    progressPercent,
    overallStatus,
    agentStatusByName,
  };
}

const TRIGGER_W = 148;
const TRIGGER_H = 88;
const AGENT_W = 236;
const AGENT_H = 128;
const OUTPUT_W = 152;
const OUTPUT_H = 88;
const COL_GAP = 64;
const ROW_GAP = 28;
const PAD_X = 28;
const PAD_TOP = 28;
const SUB_DROP = 66;
const SUB_RADIUS = 26;

export function buildWorkflowCanvasGraph(
  input: BuildWorkflowGraphInput
): WorkflowCanvasGraph {
  const {
    stages,
    items,
    runState,
    agentStatusOverrides,
    includeSubNodes = false,
  } = input;

  const itemsByStage = new Map<number, AgentActivityItem[]>();
  for (const item of items) {
    const list = itemsByStage.get(item.stageIndex) ?? [];
    list.push(item);
    itemsByStage.set(item.stageIndex, list);
  }

  const orderedStageIndexes =
    stages.length > 0
      ? stages.map((s) => s.stageIndex)
      : Array.from(itemsByStage.keys()).sort((a, b) => a - b);

  const maxRowsInAnyStage = Math.max(
    1,
    ...orderedStageIndexes.map((idx) => (itemsByStage.get(idx) ?? []).length)
  );

  const mainBandHeight =
    maxRowsInAnyStage * AGENT_H + Math.max(0, maxRowsInAnyStage - 1) * ROW_GAP;
  const centerY = PAD_TOP + mainBandHeight / 2;

  const nodes: CanvasNodeRect[] = [];
  const subNodes: SubNodeCircle[] = [];
  const edges: FlowEdge[] = [];

  const hasAnyOverrideActivity = Boolean(
    agentStatusOverrides &&
      Object.values(agentStatusOverrides).some((s) => s !== 'draft')
  );

  // 1. Trigger Node (left)
  const triggerNode: CanvasNodeRect = {
    id: 'node-trigger',
    kind: 'trigger',
    x: PAD_X,
    y: Math.round(centerY - TRIGGER_H / 2),
    width: TRIGGER_W,
    height: TRIGGER_H,
    stageIndex: -1,
    visualStatus:
      runState === 'idle' && !hasAnyOverrideActivity ? 'draft' : 'completed',
  };
  nodes.push(triggerNode);

  // 2. Stage Columns (AI Agent Nodes with embedded circular AI model badge)
  const stageColumns: CanvasNodeRect[][] = [];
  let cursorX = PAD_X + TRIGGER_W + COL_GAP;

  for (const stageIdx of orderedStageIndexes) {
    const stageItems = itemsByStage.get(stageIdx) ?? [];
    if (stageItems.length === 0) continue;

    const colTotalH =
      stageItems.length * AGENT_H + Math.max(0, stageItems.length - 1) * ROW_GAP;
    const startY = centerY - colTotalH / 2;
    const colNodes: CanvasNodeRect[] = [];

    stageItems.forEach((item, rowIdx) => {
      const y = Math.round(startY + rowIdx * (AGENT_H + ROW_GAP));
      const baseStatus = mapActivityStateToVisualStatus(item.state);
      const visualStatus =
        runState === 'idle' && agentStatusOverrides?.[item.agentId]
          ? agentStatusOverrides[item.agentId]
          : baseStatus;
      const node: CanvasNodeRect = {
        id: `node-${item.key}`,
        kind: 'agent',
        x: cursorX,
        y,
        width: AGENT_W,
        height: AGENT_H,
        stageIndex: stageIdx,
        visualStatus,
        item,
      };
      nodes.push(node);
      colNodes.push(node);

      if (includeSubNodes) {
        const isBottomInColumn = rowIdx === stageItems.length - 1;
        if (isBottomInColumn) {
          const portX = Math.round(node.x + node.width / 2);
          const portY = node.y + node.height;
          const cx = portX;
          const cy = portY + SUB_DROP;
          subNodes.push({
            id: `sub-${item.key}`,
            parentNodeId: node.id,
            cx,
            cy,
            radius: SUB_RADIUS,
            label: item.providerName,
            sublabel: item.modelId,
            providerId: item.providerId,
            portX,
            portY,
            connectorPath: buildSubConnectorPath(portX, portY, cx, cy - SUB_RADIUS),
          });
        }
      }
    });

    stageColumns.push(colNodes);
    cursorX += AGENT_W + COL_GAP;
  }

  // 3. Final Deliverable Node (right)
  const allAgentsDone =
    stageColumns.length > 0 &&
    stageColumns.every((col) => col.every((n) => n.visualStatus === 'completed'));

  const outputStatus: VisualStatusKind =
    runState === 'completed' || (runState === 'idle' && allAgentsDone)
      ? 'completed'
      : runState === 'error'
        ? 'error'
        : 'draft';

  const deliverableNode: CanvasNodeRect = {
    id: 'node-deliverable',
    kind: 'deliverable',
    x: cursorX,
    y: Math.round(centerY - OUTPUT_H / 2),
    width: OUTPUT_W,
    height: OUTPUT_H,
    stageIndex: orderedStageIndexes.length,
    visualStatus: outputStatus,
  };
  nodes.push(deliverableNode);

  // 4. Build smooth Bezier edges across columns
  const edgeGroups: CanvasNodeRect[][] = [
    [triggerNode],
    ...stageColumns,
    [deliverableNode],
  ];

  for (let g = 0; g < edgeGroups.length - 1; g++) {
    const fromGroup = edgeGroups[g];
    const toGroup = edgeGroups[g + 1];

    for (const fromNode of fromGroup) {
      for (const toNode of toGroup) {
        const startX = fromNode.x + fromNode.width;
        const startY = Math.round(fromNode.y + fromNode.height / 2);
        const endX = toNode.x;
        const endY = Math.round(toNode.y + toNode.height / 2);

        let status: FlowEdge['status'] = 'idle';
        if (
          fromNode.visualStatus === 'completed' &&
          toNode.visualStatus === 'completed'
        ) {
          status = 'completed';
        } else if (
          fromNode.visualStatus === 'completed' &&
          (toNode.visualStatus === 'in_progress' ||
            toNode.visualStatus === 'in_review')
        ) {
          status = 'active';
        } else if (
          fromNode.visualStatus === 'in_progress' ||
          fromNode.visualStatus === 'in_review'
        ) {
          status = 'active';
        }

        edges.push({
          id: `edge-${fromNode.id}-${toNode.id}`,
          fromId: fromNode.id,
          toId: toNode.id,
          startX,
          startY,
          endX,
          endY,
          path: buildBezierPath(startX, startY, endX, endY),
          status,
        });
      }
    }
  }

  const maxBottomY = Math.max(
    ...nodes.map((n) => n.y + n.height),
    ...(subNodes.length > 0
      ? subNodes.map((s) => s.cy + s.radius + 36)
      : [0])
  );

  return {
    width: cursorX + OUTPUT_W + PAD_X,
    height: Math.max(196, maxBottomY + 28),
    nodes,
    subNodes,
    edges,
  };
}
