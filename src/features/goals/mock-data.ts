// MOCK DATA - replaced by Supabase in Phase 8
import type { Goal } from "./types";

const money = (amount: number) => ({ amount, currency: "IRT" as const });

export const MOCK_GOALS: Goal[] = [
  {
    id: "goal-car",
    title: "پیش‌پرداخت خودرو",
    targetAmount: money(700_000_000),
    startDate: "2025-12-25T12:00:00",
    dueDate: "2028-06-20T12:00:00",
    priority: "high",
    status: "in_progress",
    icon: "car",
    gradient: "green",
    contributions: [
      { id: "car-c1", date: "2026-01-25T12:00:00", amount: money(25_000_000) },
      { id: "car-c2", date: "2026-03-25T12:00:00", amount: money(30_000_000) },
      { id: "car-c3", date: "2026-05-25T12:00:00", amount: money(35_000_000) },
      { id: "car-c4", date: "2026-07-25T12:00:00", amount: money(40_000_000) },
      { id: "car-c5", date: "2026-09-25T12:00:00", amount: money(45_000_000) },
      { id: "car-c6", date: "2026-11-25T12:00:00", amount: money(50_000_000) },
    ],
  },
  {
    id: "goal-travel",
    title: "سفر خانوادگی",
    targetAmount: money(160_000_000),
    startDate: "2026-01-25T12:00:00",
    dueDate: "2027-09-20T12:00:00",
    priority: "medium",
    status: "in_progress",
    icon: "plane",
    gradient: "blue",
    contributions: [
      {
        id: "travel-c1",
        date: "2026-02-25T12:00:00",
        amount: money(15_000_000),
      },
      {
        id: "travel-c2",
        date: "2026-05-25T12:00:00",
        amount: money(20_000_000),
      },
      {
        id: "travel-c3",
        date: "2026-08-25T12:00:00",
        amount: money(20_000_000),
      },
      {
        id: "travel-c4",
        date: "2026-11-25T12:00:00",
        amount: money(25_000_000),
      },
    ],
  },
  {
    id: "goal-laptop",
    title: "لپ‌تاپ جدید",
    targetAmount: money(150_000_000),
    startDate: "2025-12-25T12:00:00",
    dueDate: "2026-11-25T12:00:00",
    priority: "high",
    status: "completed",
    icon: "laptop",
    gradient: "violet",
    contributions: [
      {
        id: "laptop-c1",
        date: "2026-04-25T12:00:00",
        amount: money(50_000_000),
      },
      {
        id: "laptop-c2",
        date: "2026-08-25T12:00:00",
        amount: money(45_000_000),
      },
      {
        id: "laptop-c3",
        date: "2026-11-25T12:00:00",
        amount: money(55_000_000),
      },
    ],
  },
  {
    id: "goal-learning",
    title: "دورهٔ آموزشی",
    targetAmount: money(80_000_000),
    startDate: "2026-07-25T12:00:00",
    dueDate: "2027-04-20T12:00:00",
    priority: "low",
    status: "in_progress",
    icon: "graduation",
    gradient: "amber",
    contributions: [
      {
        id: "learning-c1",
        date: "2026-09-25T12:00:00",
        amount: money(12_000_000),
      },
      {
        id: "learning-c2",
        date: "2026-12-05T12:00:00",
        amount: money(10_000_000),
      },
    ],
  },
];
