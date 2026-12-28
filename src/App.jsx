
import { useState, useEffect, useRef } from 'react'
import { activitySummary, defaultCategories, nextOccurrence } from './trackerData.js'
import { releaseNotes, unseenReleaseNotes } from './releaseNotes.js'
import './App.css'

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function readNativeUpdateStatus() {
  if (!window.TrexNative) return { available: false }
  try {
    return JSON.parse(window.TrexNative.getUpdateStatus())
  } catch {
    return { available: false }
  }
}

function App() {
  const [activePage, setActivePage] = useState('Dashboard')
  const [appearanceMode, setAppearanceMode] = useState(() => {
    const saved = localStorage.getItem('appearance-mode')
    return ['light', 'dark', 'system'].includes(saved) ? saved : 'system'
  })

  const [goals, setGoals] = useState(() => {
    return JSON.parse(localStorage.getItem('my-goals') || '[]')
  })

  const [tasks, setTasks] = useState(() => {
    return JSON.parse(localStorage.getItem('daily-tasks') || '[]')
  })

  const [goalName, setGoalName] = useState('')
  const [goalPriority, setGoalPriority] = useState('Medium')
  const [goalCategory, setGoalCategory] = useState('Personal')
const [goalDeadline, setGoalDeadline] = useState('')
  const [taskName, setTaskName] = useState('')
  const [taskGoalId, setTaskGoalId] = useState('')
  const [taskDeadline, setTaskDeadline] = useState('')
  const [taskRepeat, setTaskRepeat] = useState('none')
  const [taskCategory, setTaskCategory] = useState('')
  const [categories, setCategories] = useState(() => {
    const saved = JSON.parse(localStorage.getItem('goal-categories') || '[]')
    return [...new Set([...defaultCategories, ...saved, ...goals.map(goal => goal.category).filter(Boolean)])]
  })
  const [newCategory, setNewCategory] = useState('')
  const [categoryFeedback, setCategoryFeedback] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [taskFilter, setTaskFilter] = useState('All')
  const [activity, setActivity] = useState(() => JSON.parse(localStorage.getItem('task-activity') || '[]'))
  const [chartDays, setChartDays] = useState(7)
  const [reminderTime, setReminderTime] = useState(() => {
    const saved = localStorage.getItem('reminder-time') || '09:00'
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(saved) ? saved : '09:00'
  })
  const touchStart = useRef(null)
  const whatsNewDialog = useRef(null)
  const [unseenReleases, setUnseenReleases] = useState(unseenReleaseNotes)
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => dateKey(new Date()))
  const [remindersEnabled, setRemindersEnabled] = useState(() => localStorage.getItem('reminders-enabled') === 'true')
  const [reminderFeedback, setReminderFeedback] = useState('')
  const [updateFeedback, setUpdateFeedback] = useState('')
  const [updateInfo, setUpdateInfo] = useState(readNativeUpdateStatus)
  const [updateNotice, setUpdateNotice] = useState(false)
  const [notificationPermission, setNotificationPermission] = useState(() =>
    window.TrexNative
      ? (window.TrexNative.hasNotificationPermission() ? 'granted' : 'default')
      : 'Notification' in window ? Notification.permission : 'unsupported'
  )
  const [installPrompt, setInstallPrompt] = useState(null)
  const [appInstalled, setAppInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  )

  useEffect(() => {
    const dialog = whatsNewDialog.current
    if (unseenReleases.length && dialog && !dialog.open) {
      dialog.showModal()
      dialog.querySelector('h2')?.focus({ preventScroll: true })
    }
  }, [unseenReleases])

  function acknowledgeWhatsNew() {
    const latestCode = Math.max(...releaseNotes.map(release => release.code))
    localStorage.setItem('last-seen-release', String(latestCode))
    setUnseenReleases([])
  }

  useEffect(() => {
    const root = document.documentElement
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
    function applyAppearance() {
      root.dataset.appearance = appearanceMode
      root.classList.toggle('app-dark-theme', appearanceMode === 'dark' || (appearanceMode === 'system' && systemTheme.matches))
      localStorage.setItem('appearance-mode', appearanceMode)
    }
    applyAppearance()
    if (systemTheme.addEventListener) {
      systemTheme.addEventListener('change', applyAppearance)
      return () => systemTheme.removeEventListener('change', applyAppearance)
    }
    systemTheme.addListener(applyAppearance)
    return () => systemTheme.removeListener(applyAppearance)
  }, [appearanceMode])

  useEffect(() => {
    if (!window.TrexNative) return undefined
    function handlePermissionResult(granted) {
      setNotificationPermission(granted ? 'granted' : 'denied')
      setRemindersEnabled(granted)
      setReminderFeedback(granted
        ? 'Reminders are on at your chosen time, including when Trex is closed on Android.'
        : 'Notifications are off. You can allow them in your phone’s app notification settings.')
    }
    window.onTrexNotificationPermissionResult = handlePermissionResult
    return () => { delete window.onTrexNotificationPermissionResult }
  }, [])

  useEffect(() => {
    if (!window.TrexNative) return undefined
    const refresh = () => setUpdateInfo(readNativeUpdateStatus())
    refresh()
    const intervalId = window.setInterval(refresh, 3000)
    return () => window.clearInterval(intervalId)
  }, [activePage])

  useEffect(() => {
    if (!updateInfo.available) return
    const dismissedKey = `update-notice-dismissed-${updateInfo.versionCode}`
    if (localStorage.getItem(dismissedKey) !== 'true') setUpdateNotice(true)
  }, [updateInfo])

  useEffect(() => {
    function captureInstallPrompt(event) {
      event.preventDefault()
      setInstallPrompt(event)
    }
    function markInstalled() {
      setAppInstalled(true)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', captureInstallPrompt)
    window.addEventListener('appinstalled', markInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt)
      window.removeEventListener('appinstalled', markInstalled)
    }
  }, [])

  async function installApp() {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') setAppInstalled(true)
    setInstallPrompt(null)
  }

  useEffect(() => {
    localStorage.setItem('my-goals', JSON.stringify(goals))
  }, [goals])

  useEffect(() => {
    localStorage.setItem('daily-tasks', JSON.stringify(tasks))
  }, [tasks])

  useEffect(() => {
    localStorage.setItem('goal-categories', JSON.stringify(categories))
  }, [categories])

  useEffect(() => {
    localStorage.setItem('task-activity', JSON.stringify(activity))
  }, [activity])

  useEffect(() => {
    localStorage.setItem('reminder-time', reminderTime)
  }, [reminderTime])

  useEffect(() => {
    if (!window.TrexNative) return
    const items = [
      ...goals.filter(goal => goal.deadline && Number(goal.progress || 0) < 100)
        .map(goal => ({ id: `goal-${goal.id}`, name: goal.name, type: 'Goal', deadline: goal.deadline })),
      ...tasks.filter(task => !task.completed)
        .map(task => ({ id: `task-${task.id}`, name: task.name, type: 'Task', deadline: task.deadline || '' }))
    ]
    try {
      window.TrexNative.syncReminderData(JSON.stringify({ enabled: remindersEnabled, time: reminderTime, items }))
    } catch {
      setReminderFeedback('Trex could not update your background reminders. Reopen the app and try again.')
    }
  }, [goals, tasks, remindersEnabled, reminderTime])

  useEffect(() => {
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/reminder-worker.js').catch(() => {})
    }
  }, [])

  useEffect(() => {
    localStorage.setItem('reminders-enabled', String(remindersEnabled))
  }, [remindersEnabled])

  useEffect(() => {
    if (window.TrexNative) return undefined
    if (!remindersEnabled || notificationPermission !== 'granted') return undefined

    function checkDueItems() {
      const now = new Date()
      const [hour, minute] = reminderTime.split(':').map(Number)
      if (now.getHours() * 60 + now.getMinutes() < hour * 60 + minute) return
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const dueItems = [
        ...goals
          .filter(goal => goal.deadline && goal.deadline <= today && Number(goal.progress || 0) < 100)
          .map(goal => ({ id: `goal-${goal.id}`, name: goal.name, type: 'Goal' })),
        ...tasks
          .filter(task => (!task.deadline || task.deadline <= today) && !task.completed)
          .map(task => ({ id: `task-${task.id}`, name: task.name, type: 'Task' }))
      ]
      const storageKey = `reminders-sent-${today}`
      const sentIds = JSON.parse(localStorage.getItem(storageKey) || '[]')
      const newItems = dueItems.filter(item => !sentIds.includes(item.id))
      if (!newItems.length) return

      localStorage.setItem(storageKey, JSON.stringify([...sentIds, ...newItems.map(item => item.id)]))
      const names = newItems.slice(0, 3).map(item => item.name).join(', ')
      const more = newItems.length > 3 ? `, and ${newItems.length - 3} more` : ''
      const body = `${newItems.length} item${newItems.length === 1 ? '' : 's'} due or overdue: ${names}${more}`

      navigator.serviceWorker?.getRegistration()
        .then(registration => {
          if (registration) {
            return registration.showNotification('Trex Goal Tracker reminder', { body, icon: '/icons/trex-goal-tracker.svg', tag: `goal-reminder-${today}` })
          }
          return new Notification('Trex Goal Tracker reminder', { body, tag: `goal-reminder-${today}` })
        })
        .catch(() => {})
    }

    checkDueItems()
    const intervalId = window.setInterval(checkDueItems, 60_000)
    return () => window.clearInterval(intervalId)
  }, [goals, tasks, remindersEnabled, notificationPermission, reminderTime])

  async function enableReminders() {
    if (window.TrexNative) {
      if (window.TrexNative.hasNotificationPermission()) {
        setNotificationPermission('granted')
        setRemindersEnabled(true)
        setReminderFeedback('Reminders are on at your chosen time, including when Trex is closed on Android.')
      } else {
        window.TrexNative.requestNotificationPermission()
        setReminderFeedback('Allow notifications in the Android prompt to turn reminders on.')
      }
      return
    }

    if (!('Notification' in window)) {
      setNotificationPermission('unsupported')
      setReminderFeedback('This browser does not support notifications.')
      return
    }

    const permission = await Notification.requestPermission()
    setNotificationPermission(permission)
    if (permission === 'granted') {
      setRemindersEnabled(true)
      setReminderFeedback('Reminders are on. Due and overdue items will be checked while the app is open.')
    } else if (permission === 'denied') {
      setRemindersEnabled(false)
      setReminderFeedback('Notifications are blocked in browser settings. Allow them for this site, then try again.')
    } else {
      setRemindersEnabled(false)
      setReminderFeedback('Notification permission was not granted.')
    }
  }

  function disableReminders() {
    setRemindersEnabled(false)
    setReminderFeedback('Task and goal reminders are off.')
  }

  function openUpdateSettings() {
    localStorage.setItem(`update-notice-dismissed-${updateInfo.versionCode}`, 'true')
    setUpdateNotice(false)
    setActivePage('Settings')
  }

  function dismissUpdateNotice() {
    localStorage.setItem(`update-notice-dismissed-${updateInfo.versionCode}`, 'true')
    setUpdateNotice(false)
  }

  function handleUpdateAction() {
    if (!window.TrexNative || !updateInfo.available) return
    if (updateInfo.status === 'ready') {
      const result = window.TrexNative.installDownloadedUpdate()
      if (result === 'permission') {
        setUpdateFeedback('Allow installs from Trex Goal Tracker in Android settings, then tap Update again.')
      } else if (result === 'not-ready') {
        setUpdateFeedback('The update file is not ready yet. Trex will retry the download when you are online.')
      } else {
        setUpdateFeedback('Android opened the installer. Confirm the update there to finish installing it.')
      }
      return
    }

    const started = window.TrexNative.retryUpdateDownload()
    setUpdateFeedback(started ? 'Downloading the update in the background…' : 'The update is already downloading.')
    setUpdateInfo(readNativeUpdateStatus())
  }

function addGoal(e) {
  e.preventDefault()

  if (!goalName.trim()) {
    alert('Please enter a goal name.')
    return
  }

  const newGoal = {
    id: Date.now(),
    name: goalName.trim(),
    progress: 0,
    priority: goalPriority,
    category: goalCategory,
    deadline: goalDeadline
  }

  setGoals(prevGoals => [...prevGoals, newGoal])

  setGoalName('')
  setGoalPriority('Medium')
  setGoalCategory('Personal')
  setGoalDeadline('')
  setCategoryFilter('All')
  e.currentTarget.querySelector('details')?.removeAttribute('open')

  setActivePage('My Goals')
}


  function updateProgress(id, amount) {
    setGoals(goals.map(goal =>
      goal.id === id
        ? {
            ...goal,
            progress: Math.min(100, Math.max(0, goal.progress + amount))
          }
        : goal
    ))
  }

  function addTask(e) {
    e.preventDefault()
    if (!taskName.trim()) return

    const linkedGoal = goals.find(goal => String(goal.id) === String(taskGoalId))
    const deadline = taskDeadline || (taskRepeat !== 'none' ? dateKey(new Date()) : '')
    setTasks(previous => [...previous, {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: taskName.trim(),
      goalId: taskGoalId,
      deadline,
      repeat: taskRepeat,
      repeatAnchorDay: deadline ? Number(deadline.slice(-2)) : undefined,
      category: taskCategory || linkedGoal?.category || 'Personal',
      completed: false
    }])
    setTaskName('')
    setTaskGoalId('')
    setTaskDeadline('')
    setTaskRepeat('none')
    setTaskCategory('')
    setTaskFilter('All')
    e.currentTarget.querySelector('details')?.removeAttribute('open')
  }

  function toggleTask(id) {
    const task = tasks.find(item => item.id === id)
    if (!task) return
    const completedNow = !task.completed
    const next = completedNow && task.repeat && task.repeat !== 'none'
      && !tasks.some(item => item.previousId === id) ? nextOccurrence(task) : null
    setTasks(previous => [
      ...previous.map(item => item.id === id ? { ...item, completed: completedNow } : item),
      ...(next ? [next] : [])
    ])
    setActivity(previous => [
      ...previous.filter(event => event.taskId !== id),
      ...(completedNow ? [{ taskId: id, date: dateKey(new Date()) }] : [])
    ])
  }

  function addCategory(event) {
    event.preventDefault()
    const name = newCategory.trim().replace(/\s+/g, ' ')
    if (!name) return
    if (name.toLowerCase() === 'all' || categories.some(category => category.toLowerCase() === name.toLowerCase())) {
      setCategoryFeedback('That category already exists.')
      return
    }
    setCategories(previous => [...previous, name])
    setNewCategory('')
    setCategoryFeedback('Category added.')
  }

  const completed = goals.filter(g => Number(g.progress) >= 100).length
  const average = goals.length
    ? Math.round(goals.reduce((sum, g) => sum + (Number(g.progress) || 0), 0) / goals.length)
    : 0
  const completedTasks = tasks.filter(task => task.completed).length
  const today = new Date()
  const todayKey = dateKey(today)
  const calendarItems = [
    ...goals.filter(goal => goal.deadline && Number(goal.progress || 0) < 100)
      .map(goal => ({ id: `goal-${goal.id}`, name: goal.name, type: 'Goal', deadline: goal.deadline })),
    ...tasks.filter(task => task.deadline && !task.completed)
      .map(task => ({ id: `task-${task.id}`, name: task.name, type: 'Task', deadline: task.deadline }))
  ]
  const upcomingDeadlines = [
    ...calendarItems
  ]
    .filter(item => item.deadline >= todayKey)
    .sort((first, second) => first.deadline.localeCompare(second.deadline))
    .slice(0, 5)

  const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1)
  const firstWeekday = monthStart.getDay()
  const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate()
  const calendarCellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7
  const calendarCells = Array.from({ length: calendarCellCount }, (_, index) => {
    const day = index - firstWeekday + 1
    if (day < 1 || day > daysInMonth) return null
    const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day)
    const key = dateKey(date)
    return { day, key, dueItems: calendarItems.filter(item => item.deadline === key) }
  })
  const selectedDateItems = calendarItems.filter(item => item.deadline === selectedCalendarDate)
  const selectedDate = new Date(`${selectedCalendarDate}T12:00:00`)
  const calendarMonthLabel = calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const focusTask = tasks.find(task => !task.completed && task.deadline === todayKey) || tasks.find(task => !task.completed)
  const focusGoal = goals.find(goal => Number(goal.progress || 0) < 100 && goal.deadline === todayKey)
    || goals.find(goal => Number(goal.progress || 0) < 100)
  const focusItem = focusTask || focusGoal
  const activityStats = activitySummary(activity, todayKey, chartDays)
  const chartMax = Math.max(1, ...activityStats.chart.map(day => day.count))

  function changeCalendarMonth(amount) {
    const nextMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + amount, 1)
    const selectedDay = Number(selectedCalendarDate.slice(-2)) || 1
    const nextDays = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate()
    setCalendarMonth(nextMonth)
    setSelectedCalendarDate(dateKey(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(selectedDay, nextDays))))
  }

  function formatDeadline(deadline) {
    return new Date(`${deadline}T00:00:00`).toLocaleDateString(undefined, {
      month: 'short', day: 'numeric', year: 'numeric'
    })
  }

  const menu = [
    { name: 'Dashboard', icon: '🏠' },
    { name: 'My Goals', icon: '🎯' },
    { name: 'Daily Tasks', icon: '📋' },
    { name: 'Settings', icon: '⚙️' }
  ]

  function startPageSwipe(event) {
    if (event.touches.length !== 1 || event.target.closest('input, select, textarea, button, a, summary, label')) {
      touchStart.current = null
      return
    }
    const touch = event.touches[0]
    touchStart.current = { x: touch.clientX, y: touch.clientY }
  }

  function finishPageSwipe(event) {
    const start = touchStart.current
    touchStart.current = null
    if (!start || !event.changedTouches.length || updateNotice) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 1.6) return
    const index = menu.findIndex(item => item.name === activePage)
    const next = menu[index + (dx < 0 ? 1 : -1)]
    if (next) {
      setActivePage(next.name)
      window.scrollTo(0, 0)
    }
  }

  function renderGoals() {
    return goals.filter(goal => categoryFilter === 'All' || (goal.category || 'Personal') === categoryFilter).map(goal => (
      <div className="goal-card" key={goal.id}>
        <h3>{goal.name}</h3>

<div className="goal-details">
  <span className={`priority ${goal.priority || 'Medium'}`}>
    {goal.priority || 'Medium'} Priority
  </span>

  <span className="category">
    {goal.category || 'Personal'}
  </span>

  {goal.deadline && (
    <span className="deadline">
      Due: {goal.deadline}
    </span>
  )}
</div>

        <div className="progress-info">
          <span>Progress</span>
          <strong>{goal.progress}%</strong>
        </div>

        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{ width: `${goal.progress}%` }}
          />
        </div>

        <div className="goal-actions">
          <button onClick={() => updateProgress(goal.id, -10)}>
            -10%
          </button>
          <button onClick={() => updateProgress(goal.id, 10)}>
            +10%
          </button>
          <button
            className="delete-btn"
            onClick={() => setGoals(goals.filter(g => g.id !== goal.id))}
          >
            Delete
          </button>
        </div>
      </div>
    ))
  }

  function renderTask(task) {
    const linkedGoal = goals.find(goal => String(goal.id) === String(task.goalId))
    return (
      <article className={`task-card${task.completed ? ' completed' : ''}`} key={task.id}>
        <label className="task-check">
          <input type="checkbox" checked={Boolean(task.completed)} onChange={() => toggleTask(task.id)}
            aria-label={`${task.completed ? 'Mark incomplete' : 'Mark complete'}: ${task.name}`} />
          <span>{task.name}</span>
        </label>
        <div className="task-meta">
          {linkedGoal && <span className="category">Goal: {linkedGoal.name}</span>}
          {task.deadline && <span className="deadline">Due: {task.deadline}</span>}
          {task.category && <span className="category">{task.category}</span>}
          {task.repeat && task.repeat !== 'none' && <span className="category">Repeats {task.repeat}</span>}
        </div>
        <button type="button" className="task-delete"
          onClick={() => setTasks(previous => previous.filter(item => item.id !== task.id))}
          aria-label={`Delete ${task.name}`}>Delete</button>
      </article>
    )
  }

  function renderPage() {
    switch (activePage) {
      case 'Dashboard':
        return (
          <>
            <p className="eyebrow">{today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <h1>Make today count.</h1>
            <p className="subtitle">A little progress is still progress.</p>

            <div className="dashboard-focus-row">
              <section className="panel focus-panel">
                <p className="focus-label">TODAY’S FOCUS</p>
                <h2>{focusItem ? focusItem.name : 'Choose one small thing to do today'}</h2>
                <p>{focusTask ? 'Daily task · one step at a time' : focusGoal ? `Goal · ${focusGoal.category || 'Personal'}` : 'Add a task or goal and it will appear here.'}</p>
                <button type="button" className="reminder-button" onClick={() => setActivePage(focusTask ? 'Daily Tasks' : focusGoal ? 'My Goals' : 'Daily Tasks')}>
                  {focusTask ? 'View today’s tasks' : focusGoal ? 'View your goals' : 'Add a task'}
                </button>
              </section>
              <section className="panel week-progress-panel">
                <div className="week-progress-heading"><h2>Task streak</h2><strong>{activityStats.streak} day{activityStats.streak === 1 ? '' : 's'}</strong></div>
                <p>Best streak · {activityStats.best} day{activityStats.best === 1 ? '' : 's'}</p>
                <span>Complete a task each day to keep your streak going.</span>
              </section>
            </div>

            <div className="dashboard-deadline-layout">
              <section className="panel calendar-panel">
                <div className="calendar-heading">
                  <div><h2>Deadline calendar</h2><p>Dates with a dot have an open due item.</p></div>
                  <div className="calendar-month-controls">
                    <button type="button" aria-label="Previous month" onClick={() => changeCalendarMonth(-1)}>‹</button>
                    <strong>{calendarMonthLabel}</strong>
                    <button type="button" aria-label="Next month" onClick={() => changeCalendarMonth(1)}>›</button>
                  </div>
                </div>
                <div className="calendar-weekdays" aria-hidden="true">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day}>{day}</span>)}</div>
                <div className="calendar-grid" aria-label={calendarMonthLabel}>
                  {calendarCells.map((cell, index) => cell ? (
                    <button
                      type="button"
                      key={cell.key}
                      className={`calendar-day${cell.key === selectedCalendarDate ? ' selected' : ''}${cell.key === todayKey ? ' today' : ''}${cell.dueItems.length ? ' has-due' : ''}`}
                      aria-label={`${formatDeadline(cell.key)}${cell.dueItems.length ? `, ${cell.dueItems.length} due item${cell.dueItems.length === 1 ? '' : 's'}` : ''}`}
                      aria-pressed={cell.key === selectedCalendarDate}
                      onClick={() => setSelectedCalendarDate(cell.key)}
                    >
                      <span>{cell.day}</span>
                      {cell.dueItems.length > 0 && <span className="calendar-day-dots" aria-hidden="true">{cell.dueItems.slice(0, 3).map(item => <i className={item.type.toLowerCase()} key={item.id} />)}</span>}
                    </button>
                  ) : <span className="calendar-day empty-day" key={`blank-${index}`} />)}
                </div>
                <div className="selected-date-deadlines">
                  <div className="selected-date-heading">
                    <strong>{selectedDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
                    <span>{selectedDateItems.length} due</span>
                  </div>
                  {selectedDateItems.length ? selectedDateItems.slice(0, 3).map(item => (
                    <div className="selected-deadline-item" key={item.id}>
                      <span className={`deadline-type ${item.type.toLowerCase()}`}>{item.type}</span>
                      <strong>{item.name}</strong>
                    </div>
                  )) : <p className="empty">No open deadlines for this date.</p>}
                </div>
              </section>

              <section className="panel coming-up-panel">
                <div className="section-heading">
                  <div><h2>Coming up</h2><p>Your next due items.</p></div>
                  <span className="deadline-count">{upcomingDeadlines.length}</span>
                </div>
                {upcomingDeadlines.length ? (
                  <ul className="deadline-list">
                    {upcomingDeadlines.slice(0, 4).map(item => (
                      <li key={item.id}>
                        <div className="deadline-item-name">
                          <span className={`deadline-type ${item.type.toLowerCase()}`}>{item.type}</span>
                          <strong>{item.name}</strong>
                        </div>
                        <time dateTime={item.deadline}>{formatDeadline(item.deadline)}</time>
                      </li>
                    ))}
                  </ul>
                ) : <p className="empty deadline-empty">No upcoming deadlines. Add a due date to a goal or task to see it here.</p>}
              </section>
            </div>

            <details className="dashboard-summary activity-summary">
              <summary>Activity chart</summary>
              <div className="chart-heading">
                <p>Tasks completed per day</p>
                <select aria-label="Chart period" value={chartDays} onChange={event => setChartDays(Number(event.target.value))}>
                  <option value={7}>7 days</option><option value={30}>30 days</option>
                </select>
              </div>
              <div className="activity-chart" role="list" aria-label="Daily task completions">
                {activityStats.chart.map(day => <div className="activity-column" role="listitem" key={day.date}
                  aria-label={`${formatDeadline(day.date)}: ${day.count} tasks completed`} title={`${day.date}: ${day.count} completed`}>
                  <div className="activity-bar-track"><span style={{ height: `${day.count / chartMax * 100}%` }} /></div>
                  {chartDays === 7 && <small>{new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</small>}
                </div>)}
              </div>
              {!activity.length && <p className="notification-note">Your chart starts when you complete a task.</p>}
            </details>

            <details className="dashboard-summary">
              <summary>Full progress summary</summary>
              <div className="dashboard-summary-grid">
                <div><span>Total goals</span><strong>{goals.length}</strong></div>
                <div><span>Completed goals</span><strong>{completed}</strong></div>
                <div><span>Overall progress</span><strong>{average}%</strong></div>
                <div><span>Daily tasks</span><strong>{tasks.length}</strong></div>
                <div><span>Completed tasks</span><strong>{completedTasks}</strong></div>
              </div>
            </details>
          </>
        )




      case 'My Goals':
        return (
          <>
            <h1>My Goals</h1>
            <p className="subtitle">Set a goal and track your progress.</p>

            <form onSubmit={addGoal} className="add-form compact-form">
              <div className="form-primary">
                <input value={goalName} onChange={e => setGoalName(e.target.value)} placeholder="What do you want to achieve?" required />
                <button type="submit">+ Add Goal</button>
              </div>
              <details className="form-options">
                <summary>Goal options</summary>
                <div className="option-fields">
                  <label>Category
                    <select value={goalCategory} onChange={e => setGoalCategory(e.target.value)}>
                      {categories.map(category => <option key={category}>{category}</option>)}
                    </select>
                  </label>
                  <label>Priority
                    <select value={goalPriority} onChange={e => setGoalPriority(e.target.value)}>
                      <option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option>
                    </select>
                  </label>
                  <label>Due date<input type="date" value={goalDeadline} onChange={e => setGoalDeadline(e.target.value)} /></label>
                </div>
              </details>
            </form>

            <details className="list-filter">
              <summary>Filter by category</summary>
              <select aria-label="Filter goals by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
                <option>All</option>{categories.map(category => <option key={category}>{category}</option>)}
              </select>
            </details>

            <section className="goal-list" aria-label="My goals">
              {goals.length ? (renderGoals().length ? renderGoals() : <p className="empty">No goals in this category.</p>) : (
                <p className="empty">No goals yet. Add your first goal above.</p>
              )}
            </section>
          </>
        )
      case 'Daily Tasks':
        return (
          <>
            <h1>Daily Tasks</h1>
            <p className="subtitle">Break your goals into daily actions.</p>
            <form onSubmit={addTask} className="add-form task-form compact-form">
              <div className="form-primary">
                <input value={taskName} onChange={e => setTaskName(e.target.value)} placeholder="What do you need to do?" aria-label="Task name" required />
                <button type="submit">+ Add Task</button>
              </div>
              <details className="form-options">
                <summary>Task options</summary>
                <div className="option-fields">
                  <label>Linked goal
                    <select value={taskGoalId} onChange={e => setTaskGoalId(e.target.value)}>
                      <option value="">No goal linked</option>
                      {goals.map(goal => <option key={goal.id} value={String(goal.id)}>{goal.name}</option>)}
                    </select>
                  </label>
                  <label>Due date<input type="date" value={taskDeadline} onChange={e => setTaskDeadline(e.target.value)} /></label>
                  <label>Category
                    <select value={taskCategory} onChange={e => setTaskCategory(e.target.value)}>
                      <option value="">Use linked goal or Personal</option>
                      {categories.map(category => <option key={category}>{category}</option>)}
                    </select>
                  </label>
                  <label>Repeat
                    <select value={taskRepeat} onChange={e => setTaskRepeat(e.target.value)}>
                      <option value="none">Does not repeat</option><option value="daily">Daily</option>
                      <option value="weekly">Weekly</option><option value="monthly">Monthly</option>
                    </select>
                  </label>
                </div>
                <p className="notification-note">Repeating tasks create the next date when completed. Without a due date, they start today.</p>
              </details>
            </form>

            <details className="list-filter">
              <summary>Filter by category</summary>
              <select aria-label="Filter tasks by category" value={taskFilter} onChange={e => setTaskFilter(e.target.value)}>
                <option>All</option>{categories.map(category => <option key={category}>{category}</option>)}
              </select>
            </details>

            <section className="task-list" aria-label="Daily tasks">
              {tasks.filter(task => !task.completed && (taskFilter === 'All' || (task.category || 'Personal') === taskFilter)).map(renderTask)}
              {!tasks.some(task => !task.completed && (taskFilter === 'All' || (task.category || 'Personal') === taskFilter)) &&
                <p className="empty task-empty">No open tasks here.</p>}
              {tasks.some(task => task.completed && (taskFilter === 'All' || (task.category || 'Personal') === taskFilter)) &&
                <details className="completed-tasks">
                  <summary>Completed tasks</summary>
                  {tasks.filter(task => task.completed && (taskFilter === 'All' || (task.category || 'Personal') === taskFilter)).map(renderTask)}
                </details>}
            </section>
          </>
        )

      case 'Settings':
        return (
          <>
            <h1>Settings</h1>
            <p className="subtitle">Manage your application.</p>
            <div className="panel appearance-settings">
              <h2>Appearance</h2>
              <p>Choose how Trex Goal Tracker looks on this device.</p>
              <div className="appearance-options" role="radiogroup" aria-label="Appearance">
                <label className={`appearance-option${appearanceMode === 'light' ? ' selected' : ''}`}>
                  <input type="radio" name="appearance" value="light" checked={appearanceMode === 'light'} onChange={() => setAppearanceMode('light')} />
                  <span><strong>Light</strong><small>Always use the light theme.</small></span>
                </label>
                <label className={`appearance-option${appearanceMode === 'dark' ? ' selected' : ''}`}>
                  <input type="radio" name="appearance" value="dark" checked={appearanceMode === 'dark'} onChange={() => setAppearanceMode('dark')} />
                  <span><strong>Dark</strong><small>Always use the dark theme.</small></span>
                </label>
                <label className={`appearance-option${appearanceMode === 'system' ? ' selected' : ''}`}>
                  <input type="radio" name="appearance" value="system" checked={appearanceMode === 'system'} onChange={() => setAppearanceMode('system')} />
                  <span><strong>Use phone setting</strong><small>Follow your device’s light or dark mode.</small></span>
                </label>
              </div>
            </div>
            <div className="panel notification-settings">
              <h2>Task and Goal Reminders</h2>
              <p>Get a reminder for unfinished tasks and goals even when Trex is closed.</p>
              <label className="reminder-time">Daily alarm time
                <input type="time" value={reminderTime} onChange={event => {
                  if (event.target.value) setReminderTime(event.target.value)
                }} />
              </label>
              <p className="notification-note">Android plays a reminder notification at this local time for due or overdue items. Battery settings may delay it.</p>
              <div className="notification-controls">
                <span className={`notification-status ${remindersEnabled && notificationPermission === 'granted' ? 'enabled' : ''}`}>
                  {notificationPermission === 'unsupported' ? 'Notifications unavailable in this browser' : remindersEnabled && notificationPermission === 'granted' ? 'Reminders are on' : notificationPermission === 'denied' ? 'Notifications blocked' : 'Reminders are off'}
                </span>
                {remindersEnabled && notificationPermission === 'granted' ? (
                  <button type="button" className="reminder-button secondary" onClick={disableReminders}>Turn reminders off</button>
                ) : notificationPermission === 'denied' && window.TrexNative ? (
                  <button type="button" className="reminder-button" onClick={() => window.TrexNative.openNotificationSettings()}>Open notification settings</button>
                ) : (
                  <button type="button" className="reminder-button" onClick={enableReminders} disabled={notificationPermission === 'unsupported'}>Enable notifications</button>
                )}
              </div>
              {reminderFeedback && <p className="reminder-feedback" role="status">{reminderFeedback}</p>}
            </div>
            <details className="dashboard-summary category-settings">
              <summary>Manage categories</summary>
              <p className="notification-note">Add a category for your goals and tasks.</p>
              <form className="category-form" onSubmit={addCategory}>
                <input value={newCategory} onChange={event => setNewCategory(event.target.value)} placeholder="Category name" aria-label="New category name" maxLength={40} required />
                <button className="reminder-button" type="submit">Add</button>
              </form>
              {categoryFeedback && <p role="status" className="notification-note">{categoryFeedback}</p>}
              <p className="notification-note">{categories.join(' · ')}</p>
            </details>
            {window.TrexNative && updateInfo.available && <div className="panel update-settings">
              <h2>Update available</h2>
              <p>Trex Goal Tracker {updateInfo.versionName} is ready to install.</p>
              {updateInfo.releaseNotes && <p className="notification-note">{updateInfo.releaseNotes}</p>}
              <p className="notification-note">Trex downloads updates in the background. Android asks you to confirm before installing.</p>
              <div className="notification-controls">
                <button type="button" className="reminder-button" onClick={handleUpdateAction} disabled={updateInfo.status === 'downloading'}>
                  {updateInfo.status === 'ready' ? 'Update' : updateInfo.status === 'downloading' ? 'Downloading…' : 'Retry download'}
                </button>
                <span className={`notification-status ${updateInfo.status === 'ready' ? 'enabled' : ''}`}>
                  {updateInfo.status === 'ready' ? 'Downloaded' : updateInfo.status === 'downloading' ? 'Downloading automatically' : 'Download needs retry'}
                </span>
              </div>
              {updateFeedback && <p className="reminder-feedback" role="status">{updateFeedback}</p>}
            </div>}
            <div className="panel install-settings">
              <h2>Install on Android</h2>
              <p>Add Trex Goal Tracker to your phone’s home screen for an app-style window and quicker access.</p>
              {appInstalled ? (
                <p className="install-status" role="status">Trex Goal Tracker is installed on this device.</p>
              ) : installPrompt ? (
                <button type="button" className="install-button" onClick={installApp}>Install Trex Goal Tracker</button>
              ) : (
                <p className="install-note">On Android, open this site in Chrome, tap ⋮, then choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
              )}
              <p className="install-note">Installation is available when this app is published on a secure HTTPS address.</p>
            </div>
            <div className="panel">
              <h2>Trex Goal Tracker</h2>
              <p>Version {releaseNotes.at(-1).version}</p>
              <p>Your goals are currently saved in this browser.</p>
              <button type="button" className="reminder-button secondary" onClick={() => setUnseenReleases([releaseNotes.at(-1)])}>What’s new</button>
            </div>
          </>
        )

      default:
        return null
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-icon" src="/icons/trex-goal-tracker-192.png" alt="" />
          <h2>Trex Goal Tracker</h2>
        </div>

        <p className="menu-label">MENU</p>

        <nav>
          {menu.map(item => (
            <button
              key={item.name}
              className={`nav-link ${
                activePage === item.name ? 'active' : ''
              }`}
              aria-current={activePage === item.name ? 'page' : undefined}
              onClick={() => setActivePage(item.name)}
            >
              <span>{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          Stay focused. Keep growing.
        </div>
      </aside>

      <main className="main-content" onTouchStart={startPageSwipe} onTouchEnd={finishPageSwipe}
        onTouchCancel={() => { touchStart.current = null }}>
        {renderPage()}
      </main>
      {unseenReleases.length > 0 && <dialog ref={whatsNewDialog} className="whats-new-dialog" aria-labelledby="whats-new-title" onClose={acknowledgeWhatsNew}>
        <h2 id="whats-new-title" tabIndex={-1}>What’s new</h2>
        {unseenReleases.map(release => <section key={release.code}>
          <p className="whats-new-version">Version {release.version}</p>
          <ul>{release.features.map(([title, description]) => <li key={title}>
            <strong>{title}</strong><span>{description}</span>
          </li>)}</ul>
        </section>)}
        <button type="button" className="reminder-button" onClick={() => whatsNewDialog.current?.close()}>Got it</button>
      </dialog>}
      {!unseenReleases.length && updateNotice && updateInfo.available && <div className="update-notice-backdrop" role="presentation">
        <section className="update-notice" role="dialog" aria-modal="true" aria-labelledby="update-notice-title">
          <span className="update-notice-icon" aria-hidden="true">↑</span>
          <h2 id="update-notice-title">New update available</h2>
          <p>Trex Goal Tracker {updateInfo.versionName} is downloading in the background.</p>
          {updateInfo.releaseNotes && <p className="update-notice-notes">{updateInfo.releaseNotes}</p>}
          <div className="update-notice-actions">
            <button type="button" className="reminder-button secondary" onClick={dismissUpdateNotice}>Not now</button>
            <button type="button" className="reminder-button" onClick={openUpdateSettings}>View update</button>
          </div>
        </section>
      </div>}
    </div>
  )
}

export default App
