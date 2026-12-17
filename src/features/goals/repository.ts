import type { Goal, GoalContribution, GoalPriority } from "./types";
import { MOCK_GOALS } from "./mock-data";

export type GoalListOptions = {
  today: string;
  monthStart: string;
  monthEnd: string;
};

export type CreateGoalInput = {
  title: string;
  targetMinor: string;
  startDate: string;
  dueDate: string | null;
  priority: GoalPriority;
  note: string | null;
};

export type UpdateGoalInput = Omit<CreateGoalInput, "startDate"> & {
  goalId: string;
};

export type AddGoalContributionInput = {
  goalId: string;
  amountMinor: string;
  contributedOn: string;
  note: string | null;
  idempotencyKey: string;
};

export interface GoalsRepository {
  list(options: GoalListOptions): Promise<Goal[]>;
  create(input: CreateGoalInput): Promise<string>;
  update(input: UpdateGoalInput): Promise<string>;
  contribute(input: AddGoalContributionInput): Promise<string>;
  voidContribution(id: string, reason: string | null): Promise<string>;
  archive(id: string, reason: string | null): Promise<string>;
}

// Provides deterministic preview data only for the protected CI auth bypass.
export class MockGoalsRepository implements GoalsRepository {
  private goals = MOCK_GOALS.map((goal) => structuredClone(goal));

  async list() {
    return this.goals.map((goal) => ({
      ...structuredClone(goal),
      archived: goal.archived ?? false,
    }));
  }

  async create(input: CreateGoalInput) {
    const id = crypto.randomUUID();
    this.goals.unshift({
      id,
      title: input.title,
      targetAmount: { amount: Number(input.targetMinor), currency: "IRT" },
      startDate: `${input.startDate}T12:00:00`,
      dueDate: input.dueDate ? `${input.dueDate}T12:00:00` : "",
      priority: input.priority,
      status: "in_progress",
      icon: "graduation",
      gradient: "green",
      contributions: [],
      note: input.note,
      archived: false,
    });
    return id;
  }

  async update(input: UpdateGoalInput) {
    this.goals = this.goals.map((goal) =>
      goal.id === input.goalId
        ? {
            ...goal,
            title: input.title,
            note: input.note,
            priority: input.priority,
            dueDate: input.dueDate ? `${input.dueDate}T12:00:00` : "",
            targetAmount: {
              amount: input.targetMinor
                ? Number(input.targetMinor)
                : goal.targetAmount.amount,
              currency: "IRT",
            },
          }
        : goal,
    );
    return input.goalId;
  }

  async contribute(input: AddGoalContributionInput) {
    const contributionId = crypto.randomUUID();
    this.goals = this.goals.map((goal) =>
      goal.id === input.goalId
        ? {
            ...goal,
            contributions: [
              ...goal.contributions,
              {
                id: contributionId,
                date: `${input.contributedOn}T12:00:00`,
                amount: { amount: Number(input.amountMinor), currency: "IRT" },
                status: "active",
                note: input.note,
              },
            ],
          }
        : goal,
    );
    return contributionId;
  }

  async voidContribution(id: string, reason: string | null) {
    this.goals = this.goals.map((goal) => ({
      ...goal,
      contributions: goal.contributions.map((item) =>
        item.id === id
          ? { ...item, status: "void", voidReason: reason }
          : item,
      ),
    }));
    return id;
  }

  async archive(id: string, reason: string | null) {
    this.goals = this.goals.map((goal) =>
      goal.id === id ? { ...goal, archived: true, archiveReason: reason } : goal,
    );
    return id;
  }
}

export const goalsRepository: GoalsRepository = new MockGoalsRepository();

export type GoalContributionRecord = GoalContribution;
