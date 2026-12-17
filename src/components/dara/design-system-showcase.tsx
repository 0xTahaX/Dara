"use client";

import { useState } from "react";
import {
  ArrowLeftRight,
  Bell,
  Check,
  ChevronDown,
  CircleDollarSign,
  Layers3,
  Lightbulb,
  MoreHorizontal,
  PiggyBank,
  Search,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  EmptyState,
  ErrorState,
  GlowCard,
  LoadingState,
  JalaliDatePicker,
  JalaliDateRangePicker,
  Logo,
  MoneyInput,
  PageHeader,
  SectionCard,
  StatCard,
  StatusBadge,
} from "@/components/dara";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui";
import { formatToman } from "@/lib/format/numbers";
import type { IsoDateRange } from "@/lib/format/jalali-date";
import { cn } from "@/lib/utils";

const tokenSwatches = [
  ["پس‌زمینه", "background"],
  ["متن", "foreground"],
  ["کارت", "card"],
  ["سطح بالاتر", "elevated"],
  ["مرز", "border"],
  ["سطح خنثی", "muted"],
  ["اصلی", "primary"],
  ["حالت شناور", "primary-hover"],
  ["تأکیدی", "accent"],
  ["موفق", "success"],
  ["هزینه / خطا", "danger"],
  ["در انتظار", "warning"],
  ["اطلاع", "info"],
  ["سبز عمیق", "deep-green"],
  ["مشکی برند", "brand-black"],
  ["سفید برند", "brand-white"],
  ["سطح روشن", "surface-light"],
] as const;

const chartTokens = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "chart-6",
] as const;

// Displays one semantic token alongside its applied color.
function Swatch({ name, token }: { name: string; token: string }) {
  return (
    <div className="border-border bg-card flex min-w-0 items-center gap-2 rounded-lg border p-2">
      <span
        className="border-border/70 size-7 shrink-0 rounded-md border"
        style={{ backgroundColor: `var(--${token})` }}
        aria-hidden="true"
      />
      <span className="text-caption truncate">{name}</span>
    </div>
  );
}

// Previews the six chart palette hues without introducing chart data.
function ChartRing() {
  return (
    <div
      className="relative size-24 shrink-0 rounded-full"
      style={{
        background:
          "conic-gradient(var(--chart-1) 0 35%, var(--chart-2) 35% 58%, var(--chart-3) 58% 79%, var(--chart-4) 79% 92%, var(--chart-5) 92% 100%)",
      }}
      role="img"
      aria-label="نمونهٔ نمایشی نمودار حلقه‌ای"
    >
      <span className="bg-card text-caption text-muted-foreground absolute inset-3 grid place-items-center rounded-full">
        نمونه
      </span>
    </div>
  );
}

// Supplies a decorative fake sparkline for the component preview only.
function MiniTrend() {
  return (
    <div aria-hidden="true" className="flex h-8 items-end gap-1">
      {[32, 52, 41, 76, 58, 88, 64].map((height, index) => (
        <span
          key={index}
          className="bg-primary/70 w-1.5 rounded-full"
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  );
}

// Demonstrates the form primitives using local-only showcase state.
function FormSamples() {
  const [checked, setChecked] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [date, setDate] = useState<string | undefined>();
  const [dateRange, setDateRange] = useState<IsoDateRange>({});
  const [money, setMoney] = useState<number | bigint | undefined>(50000);

  return (
    <SectionCard title="فرم‌ها و کنترل‌ها" icon={Search}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="sample-search">برچسب ورودی</Label>
          <Input id="sample-search" placeholder="متن نمایشی را وارد کنید" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sample-select">انتخاب</Label>
          <Select defaultValue="demo">
            <SelectTrigger id="sample-select" aria-label="انتخاب نمونه">
              <SelectValue placeholder="انتخاب کنید" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="demo">گزینهٔ نمایشی</SelectItem>
              <SelectItem value="other">گزینهٔ دیگر</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="sample-money">مبلغ نمونه</Label>
          <MoneyInput
            id="sample-money"
            value={money}
            onChange={(value) => setMoney(value ?? undefined)}
            helperAmount
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sample-date">تاریخ نمونه</Label>
          <JalaliDatePicker
            id="sample-date"
            value={date}
            onChange={setDate}
            optional
            label="انتخاب تاریخ نمونه"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="sample-date-range">بازهٔ تاریخ نمونه</Label>
          <JalaliDateRangePicker
            id="sample-date-range"
            value={dateRange}
            onChange={setDateRange}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="sample-note">یادداشت</Label>
          <Textarea id="sample-note" placeholder="متن نمونه" rows={2} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={checked}
            onCheckedChange={(value) => setChecked(value === true)}
          />
          گزینهٔ نمایشی
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>کلید تغییر وضعیت</span>
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            aria-label="کلید تغییر وضعیت نمایشی"
          />
        </label>
      </div>
    </SectionCard>
  );
}

// Groups the dialog, menu, tooltip, and sheet preview interactions.
function OverlaySamples() {
  return (
    <SectionCard title="پنجره‌ها و راهنماها" icon={Bell}>
      <div className="flex flex-wrap items-center gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">نمایش دیالوگ</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>دیالوگ نمایشی</DialogTitle>
              <DialogDescription>
                این محتوا فقط برای بررسی اجزای رابط است.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button>متوجه شدم</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary">
              منوی گزینه‌ها <ChevronDown className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>گزینه‌های نمایشی</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <Check /> گزینهٔ نخست
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Lightbulb /> گزینهٔ دوم
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="راهنما">
              <Lightbulb className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>راهنمای کوتاه نمایشی</TooltipContent>
        </Tooltip>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">نمایش پنل</Button>
          </SheetTrigger>
          <SheetContent side="start">
            <SheetHeader>
              <SheetTitle>پنل کناری</SheetTitle>
              <SheetDescription>
                نمونهٔ پنل در سمت شروع چیدمان راست‌به‌چپ.
              </SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      </div>
    </SectionCard>
  );
}

// Renders the same component catalog with a fixed light or dark token set.
function ThemePanel({ mode }: { mode: "dark" | "light" }) {
  const isDark = mode === "dark";
  const panelClass = cn(
    "theme-preview bg-background space-y-5 rounded-3xl border border-border p-4 text-foreground shadow-xl sm:p-6",
    isDark ? "theme-dark dark" : "theme-light",
  );

  return (
    <section
      className={panelClass}
      dir="rtl"
      aria-label={`پیش‌نمایش پوستهٔ ${isDark ? "تیره" : "روشن"}`}
    >
      <div className="flex items-center justify-between gap-3">
        <Logo />
        <Badge variant={isDark ? "success" : "neutral"}>
          {isDark ? "پوستهٔ تیره" : "پوستهٔ روشن"}
        </Badge>
      </div>

      <PageHeader
        title="راهنمای طراحی"
        subtitle="نمونه‌های نمایشی سیستم طراحی دارا"
        icon={Layers3}
        action={<Badge variant="info">صرفاً نمونه</Badge>}
      />

      <SectionCard title="رنگ‌ها و توکن‌ها" icon={Lightbulb}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {tokenSwatches.map(([name, token]) => (
            <Swatch key={token} name={name} token={token} />
          ))}
        </div>
        <Separator className="my-4" />
        <p className="text-caption text-muted-foreground mb-2">شش رنگ نمودار</p>
        <div className="flex flex-wrap gap-2">
          {chartTokens.map((token) => (
            <span
              key={token}
              className="border-border size-7 rounded-full border"
              style={{ backgroundColor: `var(--${token})` }}
              title={token}
            />
          ))}
        </div>
      </SectionCard>

      <SectionCard title="مقیاس تایپوگرافی" icon={Layers3}>
        <div className="space-y-3">
          <p className="text-page-title font-bold">عنوان صفحه</p>
          <p className="text-section-title font-semibold">عنوان بخش</p>
          <p className="text-body">
            متن بدنه با خوانایی مناسب برای رابط فارسی.
          </p>
          <p className="text-caption text-muted-foreground">
            متن توضیحی و برچسب
          </p>
          <p className="text-stat font-financial font-bold">
            {formatToman(12500000)}
          </p>
        </div>
      </SectionCard>

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          title="موجودی نمایشی"
          value={formatToman(28750000)}
          unit="مقدار ساختگی"
          icon={Wallet}
          change="۱۲٪"
          changeDirection="up"
          sparkline={<MiniTrend />}
        />
        <StatCard
          title="هزینهٔ نمایشی"
          value={formatToman(3250000)}
          unit="مقدار ساختگی"
          icon={CircleDollarSign}
          change="۴٪"
          changeDirection="down"
          sparkline={<MiniTrend />}
        />
      </div>

      <SectionCard title="دکمه‌ها و وضعیت‌ها" icon={ShieldCheck}>
        <div className="flex flex-wrap gap-2">
          <Button>اصلی</Button>
          <Button variant="secondary">ثانویه</Button>
          <Button variant="outline">خط دور</Button>
          <Button variant="ghost">شفاف</Button>
          <Button variant="danger">حذف نمایشی</Button>
          <Button disabled>غیرفعال</Button>
        </div>
        <Separator className="my-4" />
        <div className="flex flex-wrap gap-2">
          <StatusBadge status="income" />
          <StatusBadge status="expense" />
          <StatusBadge status="transfer" />
          <StatusBadge status="paid" />
          <StatusBadge status="pending" />
          <StatusBadge status="completed" />
          <Badge variant="neutral">خنثی</Badge>
        </div>
      </SectionCard>

      <FormSamples />

      <SectionCard title="تب‌های کپسولی" icon={ArrowLeftRight}>
        <Tabs defaultValue="month">
          <TabsList variant="pills" aria-label="بازهٔ زمانی نمایشی">
            <TabsTrigger value="month">ماه جاری</TabsTrigger>
            <TabsTrigger value="quarter">سه ماه</TabsTrigger>
            <TabsTrigger value="year">سالانه</TabsTrigger>
          </TabsList>
          <TabsContent value="month" className="text-muted-foreground text-sm">
            محتوای نمونه برای ماه جاری.
          </TabsContent>
          <TabsContent
            value="quarter"
            className="text-muted-foreground text-sm"
          >
            محتوای نمونه برای سه ماه.
          </TabsContent>
          <TabsContent value="year" className="text-muted-foreground text-sm">
            محتوای نمونه برای سالانه.
          </TabsContent>
        </Tabs>
      </SectionCard>

      <SectionCard title="کارت، پیشرفت و نمودار" icon={PiggyBank}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="bg-elevated">
            <CardHeader>
              <CardTitle>هدف نمایشی</CardTitle>
              <CardDescription>پیشرفت ساختگی</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Progress value={67} aria-label="۶۷ درصد پیشرفت نمایشی" />
              <p className="text-caption text-muted-foreground">۶۷٪ تکمیل</p>
            </CardContent>
          </Card>
          <GlowCard className="flex items-center justify-center gap-4 p-4">
            <ChartRing />
            <div>
              <p className="font-medium">توزیع نمایشی</p>
              <p className="text-caption text-muted-foreground">
                بدون دادهٔ واقعی
              </p>
            </div>
          </GlowCard>
        </div>
      </SectionCard>

      <SectionCard title="جدول نمونه" icon={Layers3}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>عنوان</TableHead>
              <TableHead>وضعیت</TableHead>
              <TableHead>مقدار</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>ردیف نمایشی یک</TableCell>
              <TableCell>
                <StatusBadge status="completed" />
              </TableCell>
              <TableCell className="font-financial">۱۲۳</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>ردیف نمایشی دو</TableCell>
              <TableCell>
                <StatusBadge status="pending" />
              </TableCell>
              <TableCell className="font-financial">۴۵۶</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </SectionCard>

      <OverlaySamples />

      <div className="grid gap-3 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>حالت خالی</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              title="هنوز موردی نیست"
              description="این متن صرفاً نمونه است."
              className="py-5"
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>حالت خطا</CardTitle>
          </CardHeader>
          <CardContent>
            <ErrorState
              title="نمونهٔ خطا"
              description="پیام خطای نمایشی."
              className="py-5"
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>حالت بارگذاری</CardTitle>
          </CardHeader>
          <CardContent>
            <LoadingState items={2} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <SectionCard title="اسکلت" icon={MoreHorizontal}>
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        </SectionCard>
        <SectionCard title="جداکننده" icon={MoreHorizontal}>
          <p className="text-sm">بالای جداکننده</p>
          <Separator className="my-3" />
          <p className="text-sm">پایین جداکننده</p>
        </SectionCard>
      </div>

      <p className="border-warning/30 bg-warning/10 text-caption text-warning rounded-xl border p-3">
        تمام مقادیر و رکوردهای این بخش ساختگی هستند و برای نمایش رابط استفاده
        شده‌اند.
      </p>
    </section>
  );
}

// Renders all reusable design primitives against pinned light and dark tokens.
export function DesignSystemShowcase() {
  return (
    <TooltipProvider delayDuration={150}>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ThemePanel mode="dark" />
        <ThemePanel mode="light" />
      </div>
    </TooltipProvider>
  );
}
