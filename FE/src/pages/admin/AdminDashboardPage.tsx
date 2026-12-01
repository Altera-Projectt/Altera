import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AdminService } from '@/services/admin.api'
import { formatVND, formatVNDShort, optimizeCloudinaryUrl } from '@/utils/format'
import { QrCode, Landmark, Copy, Check, X } from 'lucide-react'

type RevenueDayItem = {
  _id: string
  label?: string
  revenue: number
  apparelRevenue?: number
  membershipRevenue?: number
  premiumRevenue?: number
  proRevenue?: number
  membershipTransactions?: number
  transactions: number
}

type RevenueBreakdown = {
  totalGmv: number
  apparelRevenue: number
  membershipRevenue: number
  marketplaceGrossSales: number
  directStudioRevenue: number
  commissionRate: number
  sellerRoyaltyPayout: number
  platformCommissionFromMarketplace: number
  netPlatformRevenue: number
  leaderboardGrossTotal: number
}

type TopSellerItem = {
  designerId: string
  userId: string | null
  displayName: string
  username: string
  email: string
  avatar: string
  membershipTier: string
  bankAccount?: {
    bankCode: string
    bankName: string
    accountNumber: string
    accountName: string
    updatedAt?: string | null
  } | null
  totalDesigns: number
  publishedDesigns: number
  totalLikes: number
  ordersCount: number
  itemsSold: number
  grossSales: number
  sellerEarnings: number
  platformFee: number
  commissionRate: number
  topDesign?: {
    _id: string
    name: string
    thumbnail: string
    price: number
    salesCount: number
  } | null
}

type DashboardData = {
  totalCustomers: number
  totalUsers: number
  activeUsers: number
  designerProfiles: number
  designs: number
  pendingDesigns: number
  approvedDesigns: number
  totalOrders: number
  pendingOrders: number
  activeProducts: number
  pendingPayments: number
  failedPayments: number
  revenue: number
  apparelRevenue: number
  membershipRevenue: number
  premiumRevenue?: number
  proRevenue?: number
  paidTransactions: number
  membershipPaidTransactions?: number
  revenueBreakdown?: RevenueBreakdown
  topSellers?: Array<TopSellerItem>
  revenueByDay: Array<RevenueDayItem>
  revenueChart?: Array<RevenueDayItem>
}

type RevenueChartPoint = {
  key: string
  label: string
  tooltipLabel: string
  revenue: number
  apparelRevenue: number
  membershipRevenue: number
  premiumRevenue: number
  proRevenue: number
  premiumCount: number
  proCount: number
  membershipTransactions: number
  transactions: number
}

const SHOW_APPAREL_REVENUE = false as boolean

const TIME_RANGES: Array<{ label: string; value: 7 | 30 | 90 }> = [
  { label: '7 ngày', value: 7 },
  { label: '30 ngày', value: 30 },
  { label: '3 tháng', value: 90 },
]

const errorText = (error: unknown) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
  'Không thể tải dữ liệu tổng quan.'

const panel =
  'min-w-0 rounded-xl border border-blue-400/15 bg-[#0F172A] p-4 sm:p-5'

export function AdminDashboardPage() {
  const [days, setDays] = useState<7 | 30 | 90>(30)
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [payoutSeller, setPayoutSeller] = useState<TopSellerItem | null>(null)
  const [payoutAmount, setPayoutAmount] = useState<number>(0)
  const [payoutNote, setPayoutNote] = useState<string>('')
  const [copiedField, setCopiedField] = useState<string | null>(null)

  const handleOpenPayoutModal = (seller: TopSellerItem) => {
    setPayoutSeller(seller)
    setPayoutAmount(seller.sellerEarnings > 0 ? seller.sellerEarnings : 0)
    setPayoutNote(`ALTERA THANH TOAN HOA HONG ${seller.username.toUpperCase()}`)
    setCopiedField(null)
  }

  const handleCopyText = (text: string, field: string) => {
    void navigator.clipboard.writeText(text)
    setCopiedField(field)
    setTimeout(() => setCopiedField(null), 2000)
  }

  useEffect(() => {
    let current = true
    AdminService.dashboard({ days })
      .then((response) => {
        if (current) setData(response.data.data as DashboardData)
      })
      .catch((reason: unknown) => {
        if (current) setError(errorText(reason))
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [days])

  const handleSelectRange = (nextDays: 7 | 30 | 90) => {
    if (nextDays === days) return
    setLoading(true)
    setError('')
    setDays(nextDays)
  }

  const rangeLabel = useMemo(
    () => TIME_RANGES.find((item) => item.value === days)?.label ?? `${days} ngày`,
    [days]
  )

  const revenueChartData = useMemo<RevenueChartPoint[]>(() => {
    const rawDays = data?.revenueByDay ?? []
    const totalRev = Number(data?.revenue ?? 0)
    const totalApparel = Number(data?.apparelRevenue ?? 0)
    const fallbackRatio = totalRev > 0 ? Math.min(1, Math.max(0, totalApparel / totalRev)) : 0

    const byDate = new Map<
      string,
      {
        revenue: number
        apparelRevenue: number
        membershipRevenue: number
        premiumRevenue: number
        proRevenue: number
        membershipTransactions: number
        transactions: number
      }
    >()

    for (const item of rawDays) {
      const rev = Number(item.revenue ?? 0)
      const apparel =
        item.apparelRevenue !== undefined
          ? Number(item.apparelRevenue)
          : Math.round(rev * fallbackRatio)
      const membership =
        item.membershipRevenue !== undefined
          ? Number(item.membershipRevenue)
          : Math.max(0, rev - apparel)
      byDate.set(item._id, {
        revenue: rev,
        apparelRevenue: apparel,
        membershipRevenue: membership,
        premiumRevenue: Number(item.premiumRevenue ?? 0),
        proRevenue: Number(item.proRevenue ?? 0),
        membershipTransactions: Number(item.membershipTransactions ?? 0),
        transactions: Number(item.transactions ?? 0),
      })
    }

    const now = new Date()

    if (days === 90) {
      const monthMap = new Map<string, RevenueChartPoint>()
      for (let offset = 2; offset >= 0; offset -= 1) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1))
        const ym = d.toISOString().slice(0, 7)
        const mm = ym.slice(5, 7)
        const yyyy = ym.slice(0, 4)
        monthMap.set(ym, {
          key: ym,
          label: `Tháng ${mm}/${yyyy}`,
          tooltipLabel: `Tháng ${mm}/${yyyy}`,
          revenue: 0,
          apparelRevenue: 0,
          membershipRevenue: 0,
          premiumRevenue: 0,
          proRevenue: 0,
          premiumCount: 0,
          proCount: 0,
          membershipTransactions: 0,
          transactions: 0,
        })
      }

      for (const [dateStr, values] of byDate.entries()) {
        const ym = String(dateStr).slice(0, 7)
        if (!monthMap.has(ym)) {
          const mm = ym.slice(5, 7)
          const yyyy = ym.slice(0, 4)
          monthMap.set(ym, {
            key: ym,
            label: `Tháng ${mm}/${yyyy}`,
            tooltipLabel: `Tháng ${mm}/${yyyy}`,
            revenue: 0,
            apparelRevenue: 0,
            membershipRevenue: 0,
            premiumRevenue: 0,
            proRevenue: 0,
            premiumCount: 0,
            proCount: 0,
            membershipTransactions: 0,
            transactions: 0,
          })
        }
        const bucket = monthMap.get(ym)!
        bucket.revenue += values.revenue
        bucket.apparelRevenue += values.apparelRevenue
        bucket.membershipRevenue += values.membershipRevenue
        bucket.premiumRevenue += values.premiumRevenue
        bucket.proRevenue += values.proRevenue
        bucket.premiumCount = Math.round(bucket.premiumRevenue / 18000)
        bucket.proCount = Math.round(bucket.proRevenue / 36000)
        bucket.membershipTransactions += values.membershipTransactions
        bucket.transactions += values.transactions
      }

      return [...monthMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, point]) => point)
    }

    const dailyPoints: RevenueChartPoint[] = []
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset)
      )
      const dateKey = d.toISOString().slice(0, 10)
      const [yyyy, mm, dd] = dateKey.split('-')
      const found = byDate.get(dateKey)
      const premRev = found ? found.premiumRevenue : 0
      const proRev = found ? found.proRevenue : 0
      dailyPoints.push({
        key: dateKey,
        label: `${dd}/${mm}`,
        tooltipLabel: `Ngày ${dd}/${mm}/${yyyy}`,
        revenue: found ? found.revenue : 0,
        apparelRevenue: found ? found.apparelRevenue : 0,
        membershipRevenue: found ? found.membershipRevenue : 0,
        premiumRevenue: premRev,
        proRevenue: proRev,
        premiumCount: Math.round(premRev / 18000),
        proCount: Math.round(proRev / 36000),
        membershipTransactions: found ? found.membershipTransactions : 0,
        transactions: found ? found.transactions : 0,
      })
    }

    return dailyPoints
  }, [data, days])

  const hasTierBreakdown = useMemo(
    () => revenueChartData.some((p) => p.premiumRevenue > 0 || p.proRevenue > 0),
    [revenueChartData]
  )

  const vipSummary = useMemo(() => {
    const premiumTotal =
      data?.premiumRevenue !== undefined
        ? Number(data.premiumRevenue)
        : revenueChartData.reduce((s, p) => s + p.premiumRevenue, 0)
    const proTotal =
      data?.proRevenue !== undefined
        ? Number(data.proRevenue)
        : revenueChartData.reduce((s, p) => s + p.proRevenue, 0)
    const chartTx = revenueChartData.reduce((s, p) => s + p.membershipTransactions, 0)
    const txCount = data?.membershipPaidTransactions ?? chartTx
    return {
      premiumTotal,
      proTotal,
      premiumCountTotal: Math.round(premiumTotal / 18000),
      proCountTotal: Math.round(proTotal / 36000),
      txCount,
    }
  }, [data, revenueChartData])

  const breakdown = useMemo(() => {
    const rb = data?.revenueBreakdown
    const commissionRate = rb?.commissionRate ?? 0.05
    const commissionPercent = Math.round(commissionRate * 100)
    const platformPercent = 100 - commissionPercent
    const membershipRevenue = rb?.membershipRevenue ?? data?.membershipRevenue ?? 0

    if (!SHOW_APPAREL_REVENUE) {
      return {
        commissionRate,
        commissionPercent,
        platformPercent,
        totalGmv: membershipRevenue,
        apparelRevenue: 0,
        membershipRevenue,
        marketplaceGrossSales: 0,
        sellerRoyaltyPayout: 0,
        platformCommissionFromMarketplace: 0,
        directStudioRevenue: 0,
        netPlatformRevenue: membershipRevenue,
        leaderboardGrossTotal: 0,
      }
    }

    const totalGmv = rb?.totalGmv ?? data?.revenue ?? 0
    const apparelRevenue = rb?.apparelRevenue ?? data?.apparelRevenue ?? 0
    const leaderboardGrossTotal =
      rb?.leaderboardGrossTotal ??
      (data?.topSellers ?? []).reduce((sum, item) => sum + Number(item.grossSales || 0), 0)
    const marketplaceGrossSales =
      rb?.marketplaceGrossSales && rb.marketplaceGrossSales > 0
        ? rb.marketplaceGrossSales
        : leaderboardGrossTotal
    const sellerRoyaltyPayout =
      rb?.sellerRoyaltyPayout && rb.sellerRoyaltyPayout > 0
        ? rb.sellerRoyaltyPayout
        : Math.round(marketplaceGrossSales * commissionRate)
    const platformCommissionFromMarketplace = Math.max(
      0,
      marketplaceGrossSales - sellerRoyaltyPayout
    )
    const directStudioRevenue = Math.max(0, apparelRevenue - (rb?.marketplaceGrossSales ?? 0))
    const netPlatformRevenue =
      totalGmv > 0
        ? Math.max(0, totalGmv - (rb?.sellerRoyaltyPayout ?? 0))
        : platformCommissionFromMarketplace + membershipRevenue

    return {
      commissionRate,
      commissionPercent,
      platformPercent,
      totalGmv,
      apparelRevenue,
      membershipRevenue,
      marketplaceGrossSales,
      sellerRoyaltyPayout,
      platformCommissionFromMarketplace,
      directStudioRevenue,
      netPlatformRevenue,
      leaderboardGrossTotal,
    }
  }, [data])

  const topSellers = data?.topSellers ?? []

  const kpis = data
    ? [
        {
          code: '01',
          label: 'Tổng tài khoản',
          value: data.totalUsers,
          hint: `${data.activeUsers.toLocaleString()} đang hoạt động`,
          href: '/admin/users',
        },
        {
          code: '02',
          label: SHOW_APPAREL_REVENUE ? 'Hồ sơ nhà thiết kế (Sellers)' : 'Hồ sơ nhà thiết kế',
          value: data.designerProfiles,
          hint: `${data.totalCustomers.toLocaleString()} tài khoản khách hàng`,
        },
        {
          code: '03',
          label: 'Mẫu thiết kế Marketplace',
          value: data.designs,
          hint: `${data.approvedDesigns.toLocaleString()} đang mở bán · ${data.pendingDesigns.toLocaleString()} chờ duyệt`,
          href: '/admin/designs',
        },
        {
          code: '04',
          label: 'Thanh toán chờ đối soát',
          value: data.pendingPayments,
          hint: `${data.failedPayments.toLocaleString()} giao dịch thất bại`,
          href: '/admin/payments',
        },
        ...(SHOW_APPAREL_REVENUE
          ? [
              {
                code: '05',
                label: 'Tổng dòng tiền (GMV)',
                value: formatVND(data.revenue),
                hint: `Trong ${rangeLabel} · gồm đơn áo và hội viên`,
              },
              {
                code: '06',
                label: 'Doanh thu đơn hàng áo',
                value: formatVND(data.apparelRevenue),
                hint: 'Thanh toán mua áo Marketplace & Studio 3D',
              },
              {
                code: '07',
                label: 'Doanh thu gói Hội viên VIP',
                value: formatVND(data.membershipRevenue),
                hint: 'Thanh toán nâng cấp gói PREMIUM / PRO',
              },
              {
                code: '08',
                label: 'Giao dịch thành công',
                value: data.paidTransactions,
                hint: `Đã xác nhận thanh toán trong ${rangeLabel}`,
                href: '/admin/payments',
              },
              {
                code: '09',
                label: 'Kho phôi áo (Base Models)',
                value: data.activeProducts,
                hint: 'Mẫu phôi hoạt động cho Studio 3D & AI',
                href: '/admin/products',
              },
            ]
          : [
              {
                code: '05',
                label: 'Doanh thu gói Hội viên VIP',
                value: formatVND(data.membershipRevenue),
                hint: `Trong ${rangeLabel} · gói PREMIUM & PRO STUDIO`,
              },
              {
                code: '06',
                label: 'Giao dịch nâng cấp VIP',
                value: vipSummary.txCount > 0 ? vipSummary.txCount : data.paidTransactions,
                hint: `Đã xác nhận thanh toán trong ${rangeLabel}`,
                href: '/admin/payments',
              },
            ]),
      ]
    : []

  return (
    <section className="mx-auto max-w-[1500px] space-y-5 text-slate-100 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-400">
            ALTERA · ADMIN CONTROL CENTER
          </p>
          <h1 className="mt-2 text-2xl font-bold normal-case tracking-normal text-slate-100 sm:text-3xl">
            {SHOW_APPAREL_REVENUE
              ? 'Tổng quan Doanh thu & Bảng xếp hạng Người bán'
              : 'Tổng quan Doanh thu Gói Hội viên VIP'}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {SHOW_APPAREL_REVENUE
              ? 'Phân tích minh bạch các nguồn thu (Hoa hồng Sàn, Doanh thu Người bán Marketplace, Gói Hội viên VIP) và vinh danh các Creator có doanh số nổi bật.'
              : 'Theo dõi tăng trưởng doanh thu và lượt đăng ký các gói hội viên PREMIUM (18.000 ₫) & PRO STUDIO (36.000 ₫) theo thời gian thực.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/admin/payments"
            className="inline-flex items-center rounded-lg border border-cyan-400/30 bg-[#162038] px-3.5 py-2 text-xs font-semibold text-cyan-400 transition-colors hover:bg-blue-600 hover:text-slate-100"
          >
            {SHOW_APPAREL_REVENUE
              ? 'Đối soát Thanh toán Đơn áo & Hội viên'
              : 'Đối soát Thanh toán Gói Hội viên'}
          </Link>
          <Link
            to="/admin/designs"
            className="inline-flex items-center rounded-lg border border-blue-400/20 bg-[#0A1122] px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-cyan-400/40 hover:text-slate-100"
          >
            Kiểm duyệt Thiết kế ({data?.pendingDesigns ?? 0})
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-xl border border-blue-400/10 bg-[#0F172A]/60"
            />
          ))}
        </div>
      ) : (
        data && (
          <>
            {/* ── PHẦN 1: CƠ CẤU NGUỒN THU & PHÂN CHIA HOA HỒNG (REVENUE STREAMS BREAKDOWN) ── */}
            {SHOW_APPAREL_REVENUE ? (
              <article className={panel}>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-400/15 pb-4">
                  <div>
                    <div className="inline-flex items-center rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-400">
                      Bóc tách dòng tiền minh bạch
                    </div>
                    <h2 className="mt-2 text-base font-bold normal-case tracking-normal text-slate-100 sm:text-lg">
                      Cơ cấu Nguồn thu Hệ thống & Phân chia Hoa hồng Người bán
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Làm rõ nguồn thu từ <span className="font-semibold text-slate-200">Đơn hàng Áo thun (Marketplace & Studio 3D)</span>, <span className="font-semibold text-cyan-400">Hoa hồng trả cho Người bán ({breakdown.commissionPercent}%)</span>, <span className="font-semibold text-blue-400">Phí Sàn & Sản xuất ({breakdown.platformPercent}%)</span> và <span className="font-semibold text-amber-400">Gói Hội viên VIP (100% về Sàn)</span>.
                    </p>
                  </div>
                  <div className="rounded-lg border border-blue-400/20 bg-[#0A1122] px-3 py-2 text-right">
                    <p className="text-[11px] font-medium text-slate-400">Tỷ lệ chia sẻ bản quyền Creator</p>
                    <p className="mt-0.5 text-xs font-bold tracking-normal text-cyan-400">
                      Creator {breakdown.commissionPercent}% · Sàn & Sản xuất {breakdown.platformPercent}%
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  {/* Card 1: Thực thu Nền tảng ALTERA */}
                  <div className="rounded-xl border border-cyan-400/30 bg-gradient-to-b from-[#162038] to-[#0A1122] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-normal text-cyan-400">
                        1. Thực thu Nền tảng ALTERA
                      </span>
                      <span className="rounded-md bg-cyan-400/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                        Net Platform
                      </span>
                    </div>
                    <p className="mt-2.5 text-xl font-bold tracking-normal text-slate-100 sm:text-2xl">
                      {formatVND(breakdown.netPlatformRevenue)}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      Tổng thu thực tế về ALTERA sau khi trừ hoa hồng bản quyền trả cho Nhà thiết kế.
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-blue-400/15 pt-2.5 text-[11px] text-slate-300">
                      <span>Tổng GMV ({rangeLabel}):</span>
                      <span className="font-semibold text-cyan-400">{formatVND(breakdown.totalGmv)}</span>
                    </div>
                  </div>

                  {/* Card 2: Doanh số Người bán trên Marketplace */}
                  <div className="rounded-xl border border-blue-400/20 bg-[#0A1122] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-normal text-slate-100">
                        2. Doanh số của Người bán (Sellers)
                      </span>
                      <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                        Gross Sales
                      </span>
                    </div>
                    <p className="mt-2.5 text-xl font-bold tracking-normal text-blue-400 sm:text-2xl">
                      {formatVND(breakdown.marketplaceGrossSales)}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      Tổng giá trị đơn hàng áo thun bán ra từ các mẫu thiết kế của Người dùng / Creator trên sàn.
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-blue-400/15 pt-2.5 text-[11px] text-slate-300">
                      <span>Phí Sàn & Sản xuất ({breakdown.platformPercent}%):</span>
                      <span className="font-semibold text-slate-100">
                        {formatVND(breakdown.platformCommissionFromMarketplace)}
                      </span>
                    </div>
                  </div>

                  {/* Card 3: Tiền Hoa hồng trả cho Người bán */}
                  <div className="rounded-xl border border-blue-400/20 bg-[#0A1122] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-normal text-slate-100">
                        3. Hoa hồng Người bán thực nhận
                      </span>
                      <span className="rounded-md bg-cyan-400/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                        {breakdown.commissionPercent}% Royalty
                      </span>
                    </div>
                    <p className="mt-2.5 text-xl font-bold tracking-normal text-cyan-400 sm:text-2xl">
                      {formatVND(breakdown.sellerRoyaltyPayout)}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      Tiền bản quyền thiết kế ({breakdown.commissionPercent}% trên mỗi áo bán thành công) cộng trực tiếp vào ví Creator.
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-blue-400/15 pt-2.5 text-[11px] text-slate-300">
                      <span>Đơn Studio 3D trực tiếp:</span>
                      <span className="font-semibold text-slate-100">
                        {formatVND(breakdown.directStudioRevenue)}
                      </span>
                    </div>
                  </div>

                  {/* Card 4: Doanh thu Gói Hội viên VIP */}
                  <div className="rounded-xl border border-blue-400/20 bg-[#0A1122] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-normal text-slate-100">
                        4. Doanh thu Gói Hội viên VIP
                      </span>
                      <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        VIP 100%
                      </span>
                    </div>
                    <p className="mt-2.5 text-xl font-bold tracking-normal text-amber-400 sm:text-2xl">
                      {formatVND(breakdown.membershipRevenue)}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      Doanh thu bán gói <span className="text-slate-200">PREMIUM (18.000 ₫)</span> & <span className="text-slate-200">PRO STUDIO (36.000 ₫)</span> — 100% thuộc về Sàn.
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-blue-400/15 pt-2.5 text-[11px] text-slate-300">
                      <span>Tỷ lệ biên lợi nhuận:</span>
                      <span className="font-semibold text-amber-400">100% Doanh thu dịch vụ số</span>
                    </div>
                  </div>
                </div>
              </article>
            ) : (
              <article className={panel}>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-400/15 pb-4">
                  <div>
                    <div className="inline-flex items-center rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-400">
                      Trọng tâm doanh thu Gói Hội viên
                    </div>
                    <h2 className="mt-2 text-base font-bold normal-case tracking-normal text-slate-100 sm:text-lg">
                      Tổng hợp Doanh thu Gói PREMIUM &amp; PRO STUDIO
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Tập trung theo dõi hiệu quả bán gói <span className="font-semibold text-cyan-400">PREMIUM (18.000 ₫)</span> và <span className="font-semibold text-amber-400">PRO STUDIO (36.000 ₫)</span> — 100% doanh thu dịch vụ số thuộc về Sàn.
                    </p>
                  </div>
                  <div className="rounded-lg border border-blue-400/20 bg-[#0A1122] px-3 py-2 text-right">
                    <p className="text-[11px] font-medium text-slate-400">Biên lợi nhuận dịch vụ số</p>
                    <p className="mt-0.5 text-xs font-bold tracking-normal text-amber-400">
                      100% Thực thu về ALTERA
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-cyan-400/30 bg-gradient-to-b from-[#162038] to-[#0A1122] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-normal text-cyan-400">
                        Tổng doanh thu Gói Hội viên VIP ({rangeLabel})
                      </span>
                      <span className="rounded-md bg-cyan-400/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                        100% Net Platform
                      </span>
                    </div>
                    <p className="mt-2.5 text-2xl font-bold tracking-normal text-slate-100 sm:text-3xl">
                      {formatVND(breakdown.membershipRevenue)}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      Doanh thu xác nhận từ các giao dịch nâng cấp gói <span className="text-slate-200">PREMIUM (18.000 ₫)</span> và <span className="text-slate-200">PRO STUDIO (36.000 ₫)</span>.
                    </p>
                  </div>

                  <div className="rounded-xl border border-blue-400/20 bg-[#0A1122] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-normal text-slate-100">
                        Phân bổ Gói PREMIUM &amp; PRO STUDIO
                      </span>
                      <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        VIP Subscriptions
                      </span>
                    </div>
                    {hasTierBreakdown ? (
                      <>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <div className="rounded-lg border border-cyan-400/20 bg-[#162038]/60 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] text-slate-400">Gói PREMIUM (18k)</p>
                              <span className="rounded bg-cyan-400/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                                {vipSummary.premiumCountTotal.toLocaleString()} lượt
                              </span>
                            </div>
                            <p className="mt-1 text-lg font-bold tracking-normal text-cyan-400">
                              {formatVND(vipSummary.premiumTotal)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-amber-400/20 bg-[#162038]/60 p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] text-slate-400">Gói PRO STUDIO (36k)</p>
                              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                {vipSummary.proCountTotal.toLocaleString()} lượt
                              </span>
                            </div>
                            <p className="mt-1 text-lg font-bold tracking-normal text-amber-400">
                              {formatVND(vipSummary.proTotal)}
                            </p>
                          </div>
                        </div>
                        <p className="mt-2.5 text-xs text-slate-400">
                          Tổng cộng <strong className="text-slate-200">{vipSummary.txCount.toLocaleString()} lượt nâng cấp</strong> thành công trong {rangeLabel}.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-2.5 text-xl font-bold tracking-normal text-amber-400 sm:text-2xl">
                          100% Doanh thu dịch vụ số
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-slate-400">
                          PREMIUM <span className="font-semibold text-cyan-400">18.000 ₫/tháng</span> · PRO STUDIO <span className="font-semibold text-amber-400">36.000 ₫/tháng</span>.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </article>
            )}

            {/* ── PHẦN 2: BIỂU ĐỒ DOANH SỐ THEO THỜI GIAN ── */}
            <article className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-400/15 pb-3">
                <div>
                  <h2 className="text-sm font-semibold normal-case tracking-normal text-slate-100">
                    Biểu đồ biến động doanh thu ({rangeLabel} gần nhất)
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {SHOW_APPAREL_REVENUE ? (
                      <>
                        Tổng thanh toán: <span className="font-semibold text-cyan-400">{formatVND(data.revenue)}</span> · Đơn áo: <span className="font-semibold text-blue-400">{formatVND(data.apparelRevenue)}</span> · Hội viên VIP: <span className="font-semibold text-amber-400">{formatVND(data.membershipRevenue)}</span>
                      </>
                    ) : hasTierBreakdown ? (
                      <>
                        Tổng doanh thu Hội viên VIP ({rangeLabel}): <span className="font-semibold text-amber-400">{formatVND(data.membershipRevenue)}</span> ({vipSummary.txCount.toLocaleString()} lượt) · PREMIUM: <span className="font-semibold text-cyan-400">{vipSummary.premiumCountTotal.toLocaleString()} lượt</span> · PRO STUDIO: <span className="font-semibold text-amber-400">{vipSummary.proCountTotal.toLocaleString()} lượt</span>
                      </>
                    ) : (
                      <>
                        Tổng doanh thu Hội viên VIP ({rangeLabel}): <span className="font-semibold text-amber-400">{formatVND(data.membershipRevenue)}</span> · Tập trung gói <span className="font-semibold text-cyan-400">PREMIUM (18.000 ₫)</span> &amp; <span className="font-semibold text-amber-400">PRO STUDIO (36.000 ₫)</span>
                      </>
                    )}
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Bộ lọc khoảng thời gian doanh thu"
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-400/20 bg-[#0A1122] p-1"
                >
                  {TIME_RANGES.map((range) => {
                    const active = days === range.value
                    return (
                      <button
                        key={range.value}
                        type="button"
                        onClick={() => handleSelectRange(range.value)}
                        aria-pressed={active}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-blue-600 text-slate-100 shadow-sm shadow-blue-500/30'
                            : 'text-slate-400 hover:bg-[#162038] hover:text-slate-100'
                        }`}
                      >
                        {range.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="mt-4 h-72 w-full sm:h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={revenueChartData}
                    margin={{ top: 22, right: 8, left: 0, bottom: 4 }}
                    barGap={days === 30 ? 2 : 5}
                    barCategoryGap={days === 30 ? '26%' : '32%'}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(56, 189, 248, 0.12)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: 'rgba(56, 189, 248, 0.2)' }}
                      minTickGap={days === 30 ? 12 : 6}
                    />
                    <YAxis
                      tickFormatter={(value: number) =>
                        value === 0 ? '0 ₫' : formatVNDShort(Number(value))
                      }
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={68}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(22, 32, 56, 0.65)' }}
                      contentStyle={{
                        backgroundColor: '#0A1122',
                        borderColor: 'rgba(34, 211, 238, 0.3)',
                        borderRadius: '0.5rem',
                        color: '#f1f5f9',
                        fontSize: '12px',
                      }}
                      labelFormatter={(_, payload) => {
                        const first = payload?.[0]?.payload as RevenueChartPoint | undefined
                        if (!first) return ''
                        if (!SHOW_APPAREL_REVENUE && first.membershipTransactions > 0) {
                          return `${first.tooltipLabel} (${first.membershipTransactions} lượt)`
                        }
                        return first.tooltipLabel
                      }}
                      formatter={(value, name) => {
                        const amount = Number(value ?? 0)
                        const label = String(name)
                        if (!SHOW_APPAREL_REVENUE && hasTierBreakdown) {
                          const unitPrice = label.includes('PREMIUM') ? 18000 : 36000
                          const count = Math.round(amount / unitPrice)
                          return [`${count} lượt · ${formatVND(amount)}`, label]
                        }
                        return [formatVND(amount), label]
                      }}
                    />
                    <Legend
                      verticalAlign="bottom"
                      height={32}
                      wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: '#cbd5e1' }}
                    />
                    {SHOW_APPAREL_REVENUE ? (
                      <>
                        <Bar
                          dataKey="revenue"
                          name="Tổng doanh thu đã thanh toán"
                          fill="#22d3ee"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={38}
                        />
                        <Bar
                          dataKey="apparelRevenue"
                          name="Doanh thu đơn áo (Marketplace & Studio)"
                          fill="#3b82f6"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={38}
                        />
                        <Bar
                          dataKey="membershipRevenue"
                          name="Doanh thu gói Hội viên VIP"
                          fill="#f59e0b"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={38}
                        />
                      </>
                    ) : hasTierBreakdown ? (
                      <>
                        <Bar
                          dataKey="premiumRevenue"
                          name="Gói PREMIUM (18.000 ₫)"
                          fill="#22d3ee"
                          radius={[3, 3, 0, 0]}
                          maxBarSize={days === 30 ? 8 : 22}
                        >
                          <LabelList
                            dataKey="premiumCount"
                            position="top"
                            fill="#67e8f9"
                            fontSize={10}
                            fontWeight={700}
                            formatter={(val) => (Number(val) > 0 ? String(val) : '')}
                          />
                        </Bar>
                        <Bar
                          dataKey="proRevenue"
                          name="Gói PRO STUDIO (36.000 ₫)"
                          fill="#f59e0b"
                          radius={[3, 3, 0, 0]}
                          maxBarSize={days === 30 ? 8 : 22}
                        >
                          <LabelList
                            dataKey="proCount"
                            position="top"
                            fill="#fcd34d"
                            fontSize={10}
                            fontWeight={700}
                            formatter={(val) => (Number(val) > 0 ? String(val) : '')}
                          />
                        </Bar>
                      </>
                    ) : (
                      <Bar
                        dataKey="membershipRevenue"
                        name="Doanh thu gói Hội viên VIP (PREMIUM & PRO)"
                        fill="#f59e0b"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={days === 30 ? 12 : 24}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>

            {/* ── PHẦN 3: BẢNG THỐNG KÊ DOANH THU NGƯỜI BÁN NỔI BẬT (TOP SELLERS LEADERBOARD) ── */}
            {SHOW_APPAREL_REVENUE && (
            <article className={panel}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-400/15 pb-4">
                <div>
                  <div className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    Bảng vàng Creator & Seller tiêu biểu
                  </div>
                  <h2 className="mt-2 text-base font-bold normal-case tracking-normal text-slate-100 sm:text-lg">
                    Bảng thống kê Doanh thu Người dùng & Nhà thiết kế nổi bật
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Xếp hạng các người bán có doanh số thương mại cao nhất trên Marketplace để vinh danh, trao thưởng và theo dõi hoa hồng.
                  </p>
                </div>
                <Link
                  to="/marketplace"
                  className="inline-flex items-center rounded-lg border border-blue-400/25 bg-[#0A1122] px-3 py-1.5 text-xs font-semibold text-cyan-400 transition-colors hover:border-cyan-400/50 hover:bg-[#162038]"
                >
                  Xem Sàn Marketplace
                </Link>
              </div>

              {topSellers.length === 0 ? (
                <div className="mt-4 rounded-xl border border-blue-400/15 bg-[#0A1122] p-8 text-center">
                  <p className="text-sm font-medium text-slate-300">
                    Chưa có dữ liệu nhà thiết kế trên Marketplace.
                  </p>
                </div>
              ) : (
                <>
                  {/* Top 3 Podium Highlight Cards */}
                  <div className="mt-4 grid gap-3.5 md:grid-cols-3">
                    {topSellers.slice(0, 3).map((seller, index) => {
                      const rank = index + 1
                      const badgeStyles =
                        rank === 1
                          ? 'border-amber-400/40 bg-gradient-to-b from-amber-500/15 via-[#162038] to-[#0A1122]'
                          : rank === 2
                            ? 'border-cyan-400/35 bg-gradient-to-b from-cyan-500/10 via-[#162038] to-[#0A1122]'
                            : 'border-blue-400/25 bg-gradient-to-b from-blue-500/10 via-[#162038] to-[#0A1122]'
                      const rankBadge =
                        rank === 1
                          ? 'bg-amber-400 text-slate-950'
                          : rank === 2
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-blue-500 text-slate-100'

                      return (
                        <div
                          key={seller.designerId}
                          className={`relative rounded-xl border p-4 transition-all ${badgeStyles}`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-cyan-400/30 bg-[#060B16] text-sm font-bold text-cyan-400">
                                {seller.avatar ? (
                                  <img
                                    src={optimizeCloudinaryUrl(seller.avatar, 96)}
                                    alt={seller.displayName}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  seller.displayName.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <Link
                                    to={`/designer/${seller.username}`}
                                    className="truncate text-sm font-bold tracking-normal text-slate-100 hover:text-cyan-400"
                                  >
                                    {seller.displayName}
                                  </Link>
                                  {seller.membershipTier !== 'FREE' && (
                                    <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                      {seller.membershipTier}
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-xs text-slate-400">
                                  @{seller.username} · {seller.publishedDesigns} mẫu đang bán
                                </p>
                              </div>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-extrabold ${rankBadge}`}
                            >
                              TOP {rank}
                            </span>
                          </div>

                          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-lg border border-blue-400/15 bg-[#060B16]/70 p-3">
                            <div>
                              <p className="text-[11px] text-slate-400">Tổng doanh số bán</p>
                              <p className="mt-0.5 text-base font-bold tracking-normal text-cyan-400">
                                {formatVND(seller.grossSales)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-400">
                                Hoa hồng nhận ({Math.round(seller.commissionRate * 100)}%)
                              </p>
                              <p className="mt-0.5 text-base font-bold tracking-normal text-amber-300">
                                {formatVND(seller.sellerEarnings)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                            <span>
                              Đã bán: <strong className="text-slate-200">{seller.itemsSold} áo</strong> ({seller.ordersCount} đơn)
                            </span>
                            <span>
                              Phí sàn: <strong className="text-slate-200">{formatVND(seller.platformFee)}</strong>
                            </span>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-blue-400/15 pt-3">
                            {seller.bankAccount?.accountNumber ? (
                              <span className="inline-flex items-center gap-1.5 truncate rounded-md border border-cyan-400/30 bg-[#060B16] px-2 py-1 text-[11px] font-semibold text-cyan-400">
                                <Landmark className="h-3 w-3 shrink-0" />
                                {seller.bankAccount.bankCode} • {seller.bankAccount.accountNumber}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#060B16]/70 px-2 py-1 text-[11px] text-slate-400">
                                Chưa gắn TK Ngân hàng
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenPayoutModal(seller)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-blue-600 transition-colors"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              Thanh toán QR
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Full Leaderboard Table — Compact Frame with Fixed Height & No Horizontal Scroll */}
                  <div className="mt-4 max-h-[360px] overflow-y-auto rounded-xl border border-blue-400/15 bg-[#0A1122]">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm">
                      <thead className="sticky top-0 z-10 border-b border-blue-400/15 bg-[#162038] text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        <tr>
                          <th className="w-12 px-3 py-2.5 text-center">Hạng</th>
                          <th className="px-3 py-2.5">Creator / Người bán</th>
                          <th className="hidden md:table-cell px-3 py-2.5">Thiết kế tiêu biểu</th>
                          <th className="px-3 py-2.5 text-right">Đã bán</th>
                          <th className="px-3 py-2.5 text-right">Doanh số &amp; Hoa hồng (5%)</th>
                          <th className="px-3 py-2.5 text-right">Về Sàn (95%)</th>
                          <th className="px-3 py-2.5">Ngân hàng &amp; Thanh toán</th>
                          <th className="w-24 px-3 py-2.5 text-right">Tỷ trọng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-blue-400/10">
                        {topSellers.map((seller, idx) => {
                          const rank = idx + 1
                          const sharePercent =
                            breakdown.leaderboardGrossTotal > 0
                              ? Math.round((seller.grossSales / breakdown.leaderboardGrossTotal) * 100)
                              : 0

                          return (
                            <tr
                              key={seller.designerId}
                              className="transition-colors hover:bg-[#162038]/50"
                            >
                              <td className="px-3 py-2.5 text-center">
                                <span
                                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                                    rank === 1
                                      ? 'bg-amber-400 text-slate-950'
                                      : rank === 2
                                        ? 'bg-cyan-400 text-slate-950'
                                        : rank === 3
                                          ? 'bg-blue-500 text-slate-100'
                                          : 'border border-blue-400/20 bg-[#0F172A] text-slate-300'
                                  }`}
                                >
                                  #{rank}
                                </span>
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-cyan-400/25 bg-[#0F172A] text-xs font-bold text-cyan-400">
                                    {seller.avatar ? (
                                      <img
                                        src={optimizeCloudinaryUrl(seller.avatar, 80)}
                                        alt={seller.displayName}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      seller.displayName.slice(0, 2).toUpperCase()
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <Link
                                        to={`/designer/${seller.username}`}
                                        className="truncate font-semibold tracking-normal text-slate-100 hover:text-cyan-400"
                                      >
                                        {seller.displayName}
                                      </Link>
                                      {seller.membershipTier !== 'FREE' && (
                                        <span className="shrink-0 rounded bg-amber-400/20 px-1 py-0.2 text-[9px] font-bold text-amber-300">
                                          {seller.membershipTier}
                                        </span>
                                      )}
                                    </div>
                                    <p className="truncate text-[11px] text-slate-400">
                                      @{seller.username} · {seller.publishedDesigns} mẫu
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="hidden md:table-cell px-3 py-2.5">
                                {seller.topDesign ? (
                                  <Link
                                    to={`/marketplace/${seller.topDesign._id}`}
                                    className="group flex items-center gap-2"
                                  >
                                    {seller.topDesign.thumbnail ? (
                                      <img
                                        src={optimizeCloudinaryUrl(seller.topDesign.thumbnail, 80)}
                                        alt={seller.topDesign.name}
                                        className="h-7 w-7 shrink-0 rounded-md border border-blue-400/20 bg-[#0F172A] object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-blue-400/20 bg-[#0F172A] text-[9px] font-bold text-cyan-400">
                                        3D
                                      </div>
                                    )}
                                    <p className="max-w-[140px] truncate text-xs text-slate-300 group-hover:text-cyan-400">
                                      {seller.topDesign.name}
                                    </p>
                                  </Link>
                                ) : (
                                  <span className="text-[11px] text-slate-500">Chưa đăng</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <span className="font-semibold text-slate-100">
                                  {seller.itemsSold} áo
                                </span>
                                <p className="text-[10px] text-slate-400">
                                  {seller.ordersCount} đơn
                                </p>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <span className="font-bold text-cyan-400">
                                  {formatVND(seller.grossSales)}
                                </span>
                                <p className="text-[11px] font-medium text-amber-300">
                                  +{formatVND(seller.sellerEarnings)} hoa hồng
                                </p>
                              </td>
                              <td className="px-3 py-2.5 text-right font-medium text-slate-300">
                                {formatVND(seller.platformFee)}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  {seller.bankAccount?.accountNumber ? (
                                    <div className="min-w-0">
                                      <p className="truncate font-mono text-xs font-bold text-cyan-400">
                                        {seller.bankAccount.bankCode} • {seller.bankAccount.accountNumber}
                                      </p>
                                      <p className="truncate text-[10px] text-slate-400">
                                        {seller.bankAccount.accountName}
                                      </p>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">Chưa cập nhật</span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPayoutModal(seller)}
                                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-400/30 bg-[#162038] px-2.5 py-1 text-[11px] font-bold text-cyan-400 hover:bg-blue-500 hover:text-white hover:border-blue-500 transition-colors"
                                  >
                                    <QrCode className="h-3.5 w-3.5" />
                                    QR Hoa hồng
                                  </button>
                                </div>
                              </td>
                              <td className="w-24 px-3 py-2.5 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <div className="h-1.5 w-12 overflow-hidden rounded-full bg-[#060B16]">
                                    <div
                                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                                      style={{ width: `${Math.max(sharePercent, seller.grossSales > 0 ? 8 : 0)}%` }}
                                    />
                                  </div>
                                  <span className="text-xs font-semibold text-slate-300">
                                    {sharePercent}%
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </article>
            )}

            {/* ── PHẦN 4: CHỈ SỐ VẬN HÀNH HỆ THỐNG (KPI CARDS - KHÔNG DÙNG ICON) ── */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {kpis.map(({ code, label, value, hint, href }) => {
                const card = (
                  <article className="flex h-full min-h-32 flex-col rounded-xl border border-blue-400/15 bg-[#0F172A] p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3 border-b border-blue-400/15 pb-3">
                      <p className="min-w-0 text-sm font-medium leading-snug tracking-normal text-slate-100">
                        {label}
                      </p>
                      <span className="shrink-0 rounded bg-[#162038] px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-400">
                        {code}
                      </span>
                    </div>
                    <p className="mt-3 break-words text-xl font-semibold tracking-normal text-cyan-400 sm:text-2xl">
                      {typeof value === 'number' ? value.toLocaleString() : value}
                    </p>
                    <p className="mt-auto pt-3 text-xs leading-relaxed text-slate-400">{hint}</p>
                  </article>
                )
                return href ? (
                  <Link
                    key={label}
                    to={href}
                    className="block rounded-xl transition-all hover:border-cyan-400/50 focus-visible:outline-cyan-400"
                  >
                    {card}
                  </Link>
                ) : (
                  <div key={label}>{card}</div>
                )
              })}
            </div>
          </>
        )
      )}

      {/* MODAL QUÉT MÃ VIETQR THANH TOÁN HOA HỒNG CHO CREATOR / SELLER */}
      {payoutSeller && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#060B16]/85 p-4 backdrop-blur-sm"
          onClick={() => setPayoutSeller(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-2xl border border-cyan-400/30 bg-[#0F172A] p-6 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPayoutSeller(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-[#162038] hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/30 bg-[#162038] text-cyan-400">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold tracking-normal text-slate-100">
                  Thanh toán Hoa hồng qua VietQR
                </h3>
                <p className="text-xs text-slate-400">
                  Creator: <strong className="text-slate-100">{payoutSeller.displayName}</strong> (@{payoutSeller.username})
                </p>
              </div>
            </div>

            {payoutSeller.bankAccount?.accountNumber && payoutSeller.bankAccount?.bankCode ? (
              <div className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-[200px_1fr] items-center rounded-xl border border-cyan-400/25 bg-[#0A1122] p-4">
                  <div className="flex flex-col items-center justify-center rounded-xl bg-white p-2.5 shadow-md mx-auto">
                    <img
                      src={`https://img.vietqr.io/image/${encodeURIComponent(payoutSeller.bankAccount.bankCode)}-${encodeURIComponent(payoutSeller.bankAccount.accountNumber)}-compact2.png?amount=${Math.max(0, Math.round(payoutAmount || 0))}&addInfo=${encodeURIComponent(payoutNote)}&accountName=${encodeURIComponent(payoutSeller.bankAccount.accountName || '')}`}
                      alt="VietQR thanh toán hoa hồng"
                      className="h-44 w-44 object-contain"
                    />
                    <span className="mt-1 text-[10px] font-bold text-slate-700">
                      Quét bằng App Ngân hàng bất kỳ
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <span className="text-slate-400">Ngân hàng thụ hưởng:</span>
                      <p className="font-semibold text-slate-100 mt-0.5">
                        {payoutSeller.bankAccount.bankCode} — {payoutSeller.bankAccount.bankName}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-400">Số tài khoản:</span>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="font-mono text-base font-bold text-cyan-400">
                          {payoutSeller.bankAccount.accountNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(payoutSeller.bankAccount!.accountNumber, 'stk')}
                          className="inline-flex items-center gap-1 rounded border border-cyan-400/30 bg-[#162038] px-2 py-0.5 text-[10px] font-semibold text-cyan-400 hover:bg-blue-500 hover:text-white"
                        >
                          {copiedField === 'stk' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedField === 'stk' ? 'Đã chép' : 'Sao chép'}
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-400">Chủ tài khoản:</span>
                      <p className="font-bold uppercase text-slate-100 mt-0.5">
                        {payoutSeller.bankAccount.accountName}
                      </p>
                    </div>

                    <div className="pt-1 border-t border-blue-400/15">
                      <span className="text-slate-400">Doanh số bán / Hoa hồng (5%):</span>
                      <p className="font-semibold text-slate-200 mt-0.5">
                        {formatVND(payoutSeller.grossSales)} → <strong className="text-cyan-400">{formatVND(payoutSeller.sellerEarnings)}</strong>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Số tiền chuyển khoản (VNĐ)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(Number(e.target.value))}
                      className="w-full rounded-xl border border-cyan-400/30 bg-[#162038] px-3 py-2 text-sm font-bold text-cyan-400 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Nội dung chuyển khoản
                    </label>
                    <input
                      type="text"
                      value={payoutNote}
                      onChange={(e) => setPayoutNote(e.target.value)}
                      className="w-full rounded-xl border border-cyan-400/30 bg-[#162038] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-cyan-400/30 bg-[#0A1122] p-6 text-center">
                <Landmark className="mx-auto h-8 w-8 text-slate-400 mb-2" />
                <p className="text-sm font-semibold text-slate-200">
                  Người dùng này chưa cập nhật tài khoản ngân hàng
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Creator cần vào trang <strong>Hồ sơ cá nhân (/profile) → Tổng quan → Tài khoản Ngân hàng nhận thanh toán</strong> để lưu số tài khoản trước khi Admin tạo mã QR.
                </p>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setPayoutSeller(null)}
                className="rounded-xl bg-blue-500 px-5 py-2 text-xs font-bold text-white hover:bg-blue-600 transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
