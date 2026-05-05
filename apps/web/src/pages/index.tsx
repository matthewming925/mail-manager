import Head from 'next/head';
import { clsx } from 'clsx';

const NAV_ITEMS = [
  { label: 'Overview', href: '/' },
  { label: 'Applications', href: '/applications' },
  { label: 'Approvals', href: '/approvals', badge: true },
  { label: 'Calendar', href: '/calendar' },
  { label: 'Audit Log', href: '/audit' },
  { label: 'Settings', href: '/settings' },
];

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Head>
        <title>Mail Manager — Dashboard</title>
      </Head>

      {/* Top Navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-8">
              <span className="text-xl font-bold text-primary-600">Mail Manager</span>
              <nav className="hidden md:flex gap-1">
                {NAV_ITEMS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className={clsx(
                      'px-3 py-2 rounded-md text-sm font-medium transition-colors',
                      item.href === '/'
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-slate-600 hover:bg-slate-100',
                    )}
                  >
                    {item.label}
                    {item.badge && (
                      <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary-100 text-primary-700">
                        3
                      </span>
                    )}
                  </a>
                ))}
              </nav>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-slate-500">2 accounts connected</span>
              <div className="h-8 w-8 rounded-full bg-primary-600 flex items-center justify-center text-white text-sm font-medium">
                U
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Active Applications', value: '12', delta: '+2 this week', color: 'text-primary-600' },
            { label: 'Pending Approvals', value: '3', delta: 'needs review', color: 'text-amber-600' },
            { label: 'Interviews Scheduled', value: '5', delta: 'next 7 days', color: 'text-green-600' },
            { label: 'Rejections This Month', value: '4', delta: '2 auto-tracked', color: 'text-slate-500' },
          ].map((stat) => (
            <div key={stat.label} className="bg-white rounded-lg border border-slate-200 p-5">
              <p className="text-sm text-slate-500 mb-1">{stat.label}</p>
              <p className={`text-3xl font-bold ${stat.color}`}>{stat.value}</p>
              <p className="text-xs text-slate-400 mt-1">{stat.delta}</p>
            </div>
          ))}
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Applications Board */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Applications</h2>
              <div className="flex gap-2">
                {['All', 'Active', 'Interview', 'Offer', 'Rejected'].map((filter) => (
                  <button
                    key={filter}
                    className={clsx(
                      'px-3 py-1.5 text-xs font-medium rounded-md border transition-colors',
                      filter === 'All'
                        ? 'bg-primary-50 border-primary-200 text-primary-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Company</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Role</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Status</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Last Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    { company: 'Stripe', role: 'Senior Engineer', status: 'INTERVIEW_SCHEDULED', date: '2h ago' },
                    { company: 'Figma', role: 'Staff Engineer', status: 'WAITING_USER_APPROVAL', date: '4h ago' },
                    { company: 'Linear', role: 'Full-stack Engineer', status: 'RECRUITER_CONTACTED', date: '1d ago' },
                    { company: 'Vercel', role: 'Platform Engineer', status: 'REJECTED', date: '2d ago' },
                    { company: 'Notion', role: 'Backend Engineer', status: 'OFFER_STAGE', date: '3d ago' },
                  ].map((app, i) => (
                    <tr key={i} className="hover:bg-slate-50 cursor-pointer">
                      <td className="px-4 py-3 font-medium text-slate-900">{app.company}</td>
                      <td className="px-4 py-3 text-slate-600">{app.role}</td>
                      <td className="px-4 py-3">
                        <span
                          className={clsx(
                            'inline-flex px-2 py-1 text-xs font-medium rounded-full',
                            app.status === 'INTERVIEW_SCHEDULED'
                              ? 'bg-green-50 text-green-700'
                              : app.status === 'WAITING_USER_APPROVAL'
                                ? 'bg-amber-50 text-amber-700'
                                : app.status === 'OFFER_STAGE'
                                  ? 'bg-primary-50 text-primary-700'
                                  : app.status === 'REJECTED'
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-blue-50 text-blue-700',
                          )}
                        >
                          {app.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400">{app.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Pending Approvals + Activity */}
          <div className="space-y-4">
            <div className="bg-white rounded-lg border border-slate-200 p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-4">Pending Approvals</h2>
              <div className="space-y-3">
                {[
                  {
                    company: 'Figma',
                    action: 'Send availability for Technical Interview',
                    time: '4 hours ago',
                    urgency: 'high',
                  },
                  {
                    company: 'Stripe',
                    action: 'Reply to reschedule request',
                    time: '1 day ago',
                    urgency: 'normal',
                  },
                  {
                    company: 'Airbnb',
                    action: 'Review recruiter outreach',
                    time: '2 days ago',
                    urgency: 'low',
                  },
                ].map((item, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-md border border-slate-100 hover:border-primary-200 hover:bg-primary-50/30 cursor-pointer transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{item.company}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{item.action}</p>
                      </div>
                      {item.urgency === 'high' && (
                        <span className="inline-flex px-1.5 py-0.5 text-xs font-medium bg-red-50 text-red-600 rounded">
                          High
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-2">{item.time}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-lg border border-slate-200 p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-4">Recent Activity</h2>
              <div className="space-y-2">
                {[
                  { event: 'Email sent to Stripe recruiter', time: '10 min ago', type: 'sent' },
                  { event: 'Interview scheduled for Linear', time: '2h ago', type: 'calendar' },
                  { event: 'New application: Notion', time: '3d ago', type: 'app' },
                  { event: 'Status changed to Offer Stage', time: '3d ago', type: 'status' },
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-3 py-2">
                    <div
                      className={clsx(
                        'mt-1 h-2 w-2 rounded-full flex-shrink-0',
                        item.type === 'sent'
                          ? 'bg-green-400'
                          : item.type === 'calendar'
                            ? 'bg-blue-400'
                            : item.type === 'app'
                              ? 'bg-primary-400'
                              : 'bg-slate-400',
                      )}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-slate-700 truncate">{item.event}</p>
                      <p className="text-xs text-slate-400">{item.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
