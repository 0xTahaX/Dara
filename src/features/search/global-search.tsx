"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Search } from "lucide-react";
import { searchRecordsAction } from "@/app/actions/search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NAVIGATION_ITEMS } from "@/config/navigation";
import type { GlobalSearchResult } from "./types";

const kindLabels: Record<GlobalSearchResult["kind"], string> = {
  account: "حساب",
  transaction: "تراکنش",
  goal: "هدف",
  installment: "قسط",
  debt: "بدهی یا طلب",
  asset: "دارایی",
  trade: "معامله",
  note: "یادداشت",
};

// Provides keyboard-accessible navigation and searches owner-scoped records on demand.
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [message, setMessage] = useState("");
  const [partial, setPartial] = useState(false);
  const [pending, startTransition] = useTransition();

  const normalizedQuery = query.trim().toLocaleLowerCase("fa-IR");
  const navigationMatches = useMemo(
    () =>
      NAVIGATION_ITEMS.filter((item) =>
        item.label.toLocaleLowerCase("fa-IR").includes(normalizedQuery),
      ),
    [normalizedQuery],
  );

  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k")
        return;
      event.preventDefault();
      setOpen(true);
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setResults([]);
    if (query.trim().length < 2) {
      setMessage("برای جستجو دست‌کم دو نویسه وارد کنید.");
      return;
    }
    startTransition(async () => {
      const response = await searchRecordsAction(query);
      if (!response.ok) {
        setMessage(response.message);
        return;
      }
      setResults(response.results);
      setPartial(response.partial);
      setMessage(
        response.results.length
          ? `${response.results.length} نتیجه پیدا شد.`
          : "نتیجه‌ای پیدا نشد.",
      );
    });
  }

  function navigate(href: string) {
    setOpen(false);
    setQuery("");
    setResults([]);
    router.push(href);
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) {
      setMessage("");
      setResults([]);
      setQuery("");
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="جستجوی سراسری"
        title="جستجوی سراسری · Ctrl/⌘ K"
        onClick={() => setOpen(true)}
        className="size-10"
      >
        <Search className="size-[18px]" aria-hidden="true" />
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent
          dir="rtl"
          className="top-[15%] max-h-[75dvh] -translate-y-0 overflow-y-auto sm:top-[20%]"
        >
          <DialogHeader>
            <DialogTitle>جستجوی سراسری</DialogTitle>
            <DialogDescription>
              صفحه‌ها و رکوردهای مالی خود را پیدا کنید. میانبر: Ctrl/⌘ K
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitSearch} className="flex gap-2">
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="عبارت جستجو"
              placeholder="نام حساب، تراکنش، هدف، دارایی..."
              maxLength={80}
            />
            <Button type="submit" disabled={pending || query.trim().length < 2}>
              {pending ? "جستجو…" : "جستجو"}
            </Button>
          </form>
          <div className="space-y-4">
            {!normalizedQuery && (
              <section aria-label="اقدام سریع" className="space-y-2">
                <h3 className="text-caption text-muted-foreground font-medium">
                  اقدام سریع
                </h3>
                <button
                  type="button"
                  onClick={() => navigate("/transactions?quick=create")}
                  className="hover:bg-accent focus-visible:ring-ring flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start outline-none focus-visible:ring-2"
                >
                  <Plus className="text-primary size-4" aria-hidden="true" />
                  ثبت تراکنش جدید
                  <span className="text-muted-foreground ms-auto text-xs">
                    باز کردن فرم
                  </span>
                </button>
              </section>
            )}
            {navigationMatches.length > 0 && (
              <section aria-label="صفحه‌ها" className="space-y-2">
                <h3 className="text-caption text-muted-foreground font-medium">
                  صفحه‌ها
                </h3>
                <ul className="space-y-1">
                  {navigationMatches.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        onClick={() => changeOpen(false)}
                        className="hover:bg-accent focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-lg px-3 outline-none focus-visible:ring-2"
                      >
                        <item.icon
                          className="text-muted-foreground size-4"
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                        <ArrowRight
                          className="text-muted-foreground ms-auto size-4 rtl:rotate-180"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(message || pending) && (
              <p
                role="status"
                aria-live="polite"
                className="text-caption text-muted-foreground"
              >
                {pending ? "در حال جستجو در اطلاعات شما…" : message}
              </p>
            )}
            {partial && (
              <p className="text-caption text-warning">
                بخشی از منابع در دسترس نبود؛ نتایج نمایش‌داده‌شده ممکن است کامل
                نباشند.
              </p>
            )}
            {results.length > 0 && (
              <section aria-label="نتایج رکوردها" className="space-y-2">
                <h3 className="text-caption text-muted-foreground font-medium">
                  نتایج رکوردها
                </h3>
                <ul className="max-h-64 space-y-1 overflow-y-auto">
                  {results.map((result) => (
                    <li key={`${result.kind}:${result.id}`}>
                      <Link
                        href={result.href}
                        onClick={() => changeOpen(false)}
                        className="hover:bg-accent focus-visible:ring-ring flex min-h-12 items-center gap-3 rounded-lg px-3 outline-none focus-visible:ring-2"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {result.title}
                          </span>
                          <span className="text-caption text-muted-foreground block truncate">
                            {result.description}
                          </span>
                        </span>
                        <span className="text-muted-foreground shrink-0 text-xs">
                          {kindLabels[result.kind]}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
