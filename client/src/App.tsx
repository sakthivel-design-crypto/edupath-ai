import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  Home,
  Lightbulb,
  LogOut,
  Menu,
  Mic,
  MoreHorizontal,
  Search,
  Sparkles,
  Target,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  BrowserRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import AdmissionAssistantPage from './features/admissions/AdmissionAssistantPage'
import CareerRecommendationsPage from './features/careers/CareerRecommendationsPage'
import InterviewPreparationPage from './features/interviews/InterviewPreparationPage'
import LearningPathPage from './features/learning/LearningPathPage'
import PerformanceAnalyticsPage from './features/performance/PerformanceAnalyticsPage'
import ResumeAnalyzerPage from './features/resumes/ResumeAnalyzerPage'
import StudentManagementPage from './features/students/StudentManagementPage'
import SignInPage from './pages/SignInPage'
import { apiClient } from './services/api'
import './App.css'

type NavigationItem = {
  label: string
  path: string
  icon: LucideIcon
  description: string
}

const navigationItems: NavigationItem[] = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    icon: Home,
    description: 'Your overview of student progress and next steps.',
  },
  {
    label: 'Admission Assistant',
    path: '/admission-assistant',
    icon: Sparkles,
    description: 'Explore college options, applications, and admission timelines.',
  },
  {
    label: 'Student Management',
    path: '/student-management',
    icon: Users,
    description: 'Keep student profiles, goals, and milestones organized.',
  },
  {
    label: 'Performance Analytics',
    path: '/performance-analytics',
    icon: Activity,
    description: 'Understand academic trends and identify opportunities to grow.',
  },
  {
    label: 'Resume Analyzer',
    path: '/resume-analyzer',
    icon: FileText,
    description: 'Review resume strengths and find ways to stand out.',
  },
  {
    label: 'Career Recommendations',
    path: '/career-recommendations',
    icon: Briefcase,
    description: 'Discover career paths aligned with student strengths and interests.',
  },
  {
    label: 'Learning Path',
    path: '/learning-path',
    icon: BookOpen,
    description: 'Build a personalized learning plan, one milestone at a time.',
  },
  {
    label: 'Interview Preparation',
    path: '/interview-preparation',
    icon: Mic,
    description: 'Practice interview skills and prepare for the next opportunity.',
  },
]

const performanceData = [
  { month: 'Jan', score: 68, average: 62 },
  { month: 'Feb', score: 72, average: 64 },
  { month: 'Mar', score: 70, average: 65 },
  { month: 'Apr', score: 78, average: 68 },
  { month: 'May', score: 75, average: 69 },
  { month: 'Jun', score: 84, average: 72 },
  { month: 'Jul', score: 88, average: 74 },
]

const distributionData = [
  { name: 'Strong progress', value: 42, color: '#6558dc' },
  { name: 'On track', value: 36, color: '#9e92f2' },
  { name: 'Needs focus', value: 22, color: '#dedafc' },
]

const activities = [
  {
    initials: 'AM',
    name: 'Ava Martinez',
    action: 'completed her weekly learning goal',
    time: '12 min ago',
    color: 'lavender',
  },
  {
    initials: 'JW',
    name: 'Jordan Williams',
    action: 'improved math performance by 8%',
    time: '1 hour ago',
    color: 'blue',
  },
  {
    initials: 'SK',
    name: 'Sofia Kim',
    action: 'saved a new career recommendation',
    time: '3 hours ago',
    color: 'peach',
  },
]

const recommendations = [
  {
    icon: Target,
    title: 'Focus on SAT math practice',
    description: 'A 20-minute daily review could help 12 students reach their target score.',
    tag: 'Academic growth',
    color: 'purple',
  },
  {
    icon: Briefcase,
    title: 'Explore healthcare pathways',
    description: '8 students show strong alignment with healthcare and life science careers.',
    tag: 'Career match',
    color: 'blue',
  },
]

const careerInsights = [
  { label: 'Technology', value: 78, detail: '24 students', color: 'insight-violet' },
  { label: 'Healthcare', value: 64, detail: '19 students', color: 'insight-blue' },
  { label: 'Business', value: 48, detail: '14 students', color: 'insight-peach' },
]

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

function AuthRoutes() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <div className="auth-loading" role="status">Verifying your EduPath AI session…</div>
  }

  return (
    <Routes>
      <Route
        path="/sign-in"
        element={user ? <Navigate to="/dashboard" replace /> : <SignInPage />}
      />
      <Route
        path="*"
        element={
          user
            ? <AppShell />
            : <Navigate to="/sign-in" replace state={{ from: location }} />
        }
      />
    </Routes>
  )
}

function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [backendConnected, setBackendConnected] = useState<boolean | null>(null)
  const { user, signOut, error: authError, clearError } = useAuth()
  const location = useLocation()
  const currentPage = navigationItems.find((item) => item.path === location.pathname)

  useEffect(() => {
    let active = true

    apiClient
      .get<{ status: string }>('/health', { timeout: 5000 })
      .then(() => {
        if (active) setBackendConnected(true)
      })
      .catch(() => {
        if (active) setBackendConnected(false)
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><GraduationCap size={23} strokeWidth={2.2} /></div>
          <div>
            <span className="brand-name">EduPath<span> AI</span></span>
            <span className="brand-caption">LEARN · GROW · SUCCEED</span>
          </div>
          <button
            className="icon-button sidebar-close"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigationItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {label === 'Admission Assistant' && <span className="nav-new">AI</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="mentor-card">
            <div className="mentor-icon"><Lightbulb size={17} /></div>
            <div>
              <strong>Need a hand?</strong>
              <span>Your AI guide is ready</span>
            </div>
            <ChevronRight size={16} />
          </div>
          <div className="sidebar-footer">
            <div className={`status-dot ${backendConnected ? 'status-online' : backendConnected === false ? 'status-offline' : ''}`} />
            <span>
              {backendConnected === null
                ? 'Checking backend…'
                : backendConnected
                  ? 'Backend connected'
                  : 'Backend disconnected'}
            </span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation menu"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={21} />
          </button>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{currentPage?.label ?? 'Overview'}</strong></div>
          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input aria-label="Search dashboard" placeholder="Search anything..." />
              <kbd>⌘ K</kbd>
            </label>
            <NotificationButton />
            <div className="topbar-divider" />
            <div className="profile-button">
              {user?.photoUrl
                ? <img className="avatar avatar-profile" src={user.photoUrl} alt="" />
                : <div className="avatar avatar-profile">{(user?.displayName || user?.email || 'E').slice(0, 1).toUpperCase()}</div>}
              <span className="profile-copy">
                <strong>{user?.displayName || user?.email || 'EduPath user'}</strong>
                <small>Verified account</small>
              </span>
              <button
                className="icon-button sign-out-button"
                type="button"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => void signOut()}
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </header>

        <div className="page-content">
          {authError && (
            <div className="auth-session-error" role="alert">
              <span>{authError}</span>
              <button type="button" aria-label="Dismiss message" onClick={clearError}>
                <X size={15} />
              </button>
            </div>
          )}
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/admission-assistant" element={<AdmissionAssistantPage />} />
            <Route path="/student-management" element={<StudentManagementPage />} />
            <Route path="/performance-analytics" element={<PerformanceAnalyticsPage />} />
            <Route path="/resume-analyzer" element={<ResumeAnalyzerPage />} />
            <Route path="/career-recommendations" element={<CareerRecommendationsPage />} />
            <Route path="/learning-path" element={<LearningPathPage />} />
            <Route path="/interview-preparation" element={<InterviewPreparationPage />} />
            {navigationItems.slice(8).map((item) => (
              <Route
                key={item.path}
                path={item.path}
                element={<FeaturePage item={item} />}
              />
            ))}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </main>
    </div>
  )
}

function NotificationButton() {
  const [open, setOpen] = useState(false)

  return (
    <div className="notification-wrap">
      <button
        className={`icon-button notification-button${open ? ' icon-button-selected' : ''}`}
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell size={18} />
        <span className="notification-dot" />
      </button>
      {open && (
        <div className="notification-popover">
          <strong>You’re all caught up</strong>
          <span>New student insights will appear here.</span>
        </div>
      )}
    </div>
  )
}

function DashboardPage() {
  return (
    <>
      <section className="welcome-row">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> YOUR LEARNING OVERVIEW</div>
          <h1>Welcome to EduPath AI<span className="heading-period">.</span></h1>
          <p className="welcome-subtitle">A clearer path to every student’s next big achievement.</p>
        </div>
        <div className="welcome-actions">
          <div className="demo-badge"><span /> Demo data · not live records</div>
          <button className="date-button"><Calendar size={16} /> Last 7 months <ChevronDown size={15} /></button>
        </div>
      </section>

      <section className="stats-grid" aria-label="Student summary">
        <SummaryCard
          title="Total Students"
          value="1,284"
          change="+12.8%"
          description="vs. last semester"
          icon={Users}
          iconClass="stat-icon-purple"
          trend="up"
        />
        <SummaryCard
          title="Average Performance"
          value="84.6%"
          change="+4.2%"
          description="vs. last semester"
          icon={Activity}
          iconClass="stat-icon-blue"
          trend="up"
        />
        <SummaryCard
          title="Attendance Rate"
          value="92.4%"
          change="+1.6%"
          description="vs. last semester"
          icon={Calendar}
          iconClass="stat-icon-green"
          trend="up"
        />
        <SummaryCard
          title="Career Readiness"
          value="76%"
          change="-2.1%"
          description="vs. last semester"
          icon={Target}
          iconClass="stat-icon-orange"
          trend="down"
        />
      </section>

      <section className="charts-grid">
        <PerformanceChart />
        <DistributionChart />
      </section>

      <section className="lower-grid">
        <RecentActivities />
        <Recommendations />
        <CareerInsights />
      </section>

      <footer className="page-footer">
        <span>© 2026 EduPath AI</span>
        <span>Demo dashboard · Sample student data for preview only</span>
      </footer>
    </>
  )
}

function SummaryCard({
  title,
  value,
  change,
  description,
  icon: Icon,
  iconClass,
  trend,
}: {
  title: string
  value: string
  change: string
  description: string
  icon: LucideIcon
  iconClass: string
  trend: 'up' | 'down'
}) {
  const TrendIcon = trend === 'up' ? ArrowUpRight : ArrowDownRight

  return (
    <article className="summary-card">
      <div className="summary-top">
        <span className="summary-title">{title}</span>
        <span className={`stat-icon ${iconClass}`}><Icon size={18} strokeWidth={1.9} /></span>
      </div>
      <div className="summary-value">{value}</div>
      <div className="summary-foot">
        <span className={`trend ${trend === 'up' ? 'trend-up' : 'trend-down'}`}>
          <TrendIcon size={14} /> {change}
        </span>
        <span>{description}</span>
      </div>
    </article>
  )
}

function PerformanceChart() {
  return (
    <article className="panel performance-panel">
      <div className="panel-heading">
        <div>
          <h2>Student Performance</h2>
          <p>Academic progress over time</p>
        </div>
        <button className="more-button" aria-label="More student performance options"><MoreHorizontal size={20} /></button>
      </div>
      <div className="chart-legend">
        <span><i className="legend-dot legend-purple" /> Student average</span>
        <span><i className="legend-dot legend-light" /> Cohort average</span>
        <span className="chart-period">Jan — Jul 2026</span>
      </div>
      <div className="performance-chart">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={performanceData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="#f0eff6" vertical={false} />
            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#9694a7', fontSize: 11 }} dy={10} />
            <YAxis domain={[50, 100]} axisLine={false} tickLine={false} tick={{ fill: '#9694a7', fontSize: 11 }} tickFormatter={(value: number) => `${value}%`} />
            <Tooltip
              contentStyle={{ border: '1px solid #eeedf4', borderRadius: 12, boxShadow: '0 8px 24px #241b4a12', fontSize: 12 }}
              formatter={(value) => [`${value}%`, '']}
            />
            <Line type="monotone" dataKey="score" stroke="#6b5ce7" strokeWidth={3} dot={{ r: 3, fill: '#fff', strokeWidth: 2, stroke: '#6b5ce7' }} activeDot={{ r: 5 }} />
            <Line type="monotone" dataKey="average" stroke="#b7b2d8" strokeWidth={2} strokeDasharray="5 5" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-callout"><span className="callout-check"><CheckCircle2 size={15} /></span> Students are trending <strong>14% above</strong> the cohort average.</div>
    </article>
  )
}

function DistributionChart() {
  return (
    <article className="panel distribution-panel">
      <div className="panel-heading">
        <div>
          <h2>Performance Distribution</h2>
          <p>How students are progressing</p>
        </div>
        <button className="more-button" aria-label="More distribution options"><MoreHorizontal size={20} /></button>
      </div>
      <div className="distribution-content">
        <div className="donut-wrap">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={distributionData} dataKey="value" nameKey="name" innerRadius="69%" outerRadius="92%" paddingAngle={4} stroke="none" startAngle={90} endAngle={-270}>
                {distributionData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
              </Pie>
              <Tooltip formatter={(value) => [`${value}%`, 'Students']} />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut-center"><strong>1,284</strong><span>students</span></div>
        </div>
        <div className="distribution-legend">
          {distributionData.map((item) => (
            <div className="distribution-row" key={item.name}>
              <span className="distribution-name"><i style={{ backgroundColor: item.color }} />{item.name}</span>
              <strong>{item.value}%</strong>
            </div>
          ))}
          <div className="distribution-note"><span className="note-sparkle"><Sparkles size={14} /></span> Most students are making strong progress.</div>
        </div>
      </div>
    </article>
  )
}

function RecentActivities() {
  return (
    <article className="panel activity-panel">
      <div className="panel-heading">
        <div><h2>Recent Activities</h2><p>Latest student milestones</p></div>
        <button className="text-button">View all <ChevronRight size={14} /></button>
      </div>
      <div className="activity-list">
        {activities.map((activity) => (
          <div className="activity-item" key={activity.name}>
            <div className={`avatar avatar-${activity.color}`}>{activity.initials}</div>
            <div className="activity-copy"><p><strong>{activity.name}</strong> {activity.action}</p><span><Clock size={12} /> {activity.time}</span></div>
            <button className="activity-more" aria-label={`More activity options for ${activity.name}`}><MoreHorizontal size={17} /></button>
          </div>
        ))}
      </div>
    </article>
  )
}

function Recommendations() {
  return (
    <article className="panel recommendations-panel">
      <div className="panel-heading">
        <div><h2>AI-Powered Recommendations</h2><p>Personalized ideas for your students</p></div>
        <span className="ai-chip"><Sparkles size={12} /> AI INSIGHTS</span>
      </div>
      <div className="recommendation-list">
        {recommendations.map(({ icon: Icon, title, description, tag, color }) => (
          <div className="recommendation-item" key={title}>
            <div className={`recommendation-icon recommendation-${color}`}><Icon size={17} /></div>
            <div className="recommendation-copy"><div className="recommendation-title">{title}<ChevronRight size={15} /></div><p>{description}</p><span className={`recommendation-tag tag-${color}`}>{tag}</span></div>
          </div>
        ))}
      </div>
      <button className="recommendation-link">Explore all recommendations <ChevronRight size={15} /></button>
    </article>
  )
}

function CareerInsights() {
  return (
    <article className="panel career-panel">
      <div className="panel-heading">
        <div><h2>Career Insights</h2><p>Popular paths this month</p></div>
        <button className="more-button" aria-label="More career insights"><MoreHorizontal size={20} /></button>
      </div>
      <div className="career-list">
        {careerInsights.map((insight) => (
          <div className="career-item" key={insight.label}>
            <div className="career-meta"><strong>{insight.label}</strong><span>{insight.detail}</span></div>
            <div className="career-track"><span className={insight.color} style={{ width: `${insight.value}%` }} /></div>
          </div>
        ))}
      </div>
      <div className="career-footer"><span><span className="career-trend"><ArrowUpRight size={14} /></span> Interest is up 12% this month</span><button aria-label="View career recommendations"><ChevronRight size={16} /></button></div>
    </article>
  )
}

function FeaturePage({ item }: { item: NavigationItem }) {
  const Icon = item.icon

  return (
    <section className="feature-page">
      <div className="eyebrow"><span className="eyebrow-dot" /> EDUPATH AI WORKSPACE</div>
      <div className="feature-icon"><Icon size={24} /></div>
      <h1>{item.label}</h1>
      <p>{item.description}</p>
      <div className="feature-preview">
        <div className="feature-preview-icon"><Sparkles size={18} /></div>
        <div><strong>Your {item.label.toLowerCase()} workspace is ready</strong><span>Explore tools and personalized guidance here. Dashboard figures are demo data.</span></div>
      </div>
      <NavLink className="back-link" to="/dashboard"><ChevronRight size={15} className="back-chevron" /> Back to dashboard</NavLink>
    </section>
  )
}

function NotFoundPage() {
  return (
    <section className="feature-page">
      <div className="feature-icon"><GraduationCap size={24} /></div>
      <h1>Page not found</h1>
      <p>This EduPath AI page doesn’t exist.</p>
      <NavLink className="back-link" to="/dashboard"><ChevronRight size={15} className="back-chevron" /> Back to dashboard</NavLink>
    </section>
  )
}

export default App
