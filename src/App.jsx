
import { useState, useEffect } from 'react'
import './App.css'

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
  const [remindersEnabled, setRemindersEnabled] = useState(() => localStorage.getItem('reminders-enabled') === 'true')
  const [reminderFeedback, setReminderFeedback] = useState('')
  const [updateFeedUrl, setUpdateFeedUrl] = useState(() => window.TrexUpdateSettings?.getFeedUrl() || '')
  const [updateFeedback, setUpdateFeedback] = useState('')
  const [notificationPermission, setNotificationPermission] = useState(() =>
    'Notification' in window ? Notification.permission : 'unsupported'
  )
  const [installPrompt, setInstallPrompt] = useState(null)
  const [appInstalled, setAppInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  )

  useEffect(() => {
    const root = document.documentElement
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
    function applyAppearance() {
      root.dataset.appearance = appearanceMode
      root.classList.toggle('app-dark-theme', appearanceMode === 'dark' || (appearanceMode === 'system' && systemTheme.matches))
      localStorage.setItem('appearance-mode', appearanceMode)
    }
    applyAppearance()
    systemTheme.addEventListener('change', applyAppearance)
    return () => systemTheme.removeEventListener('change', applyAppearance)
  }, [appearanceMode])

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
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/reminder-worker.js').catch(() => {})
    }
  }, [])

  useEffect(() => {
    localStorage.setItem('reminders-enabled', String(remindersEnabled))
  }, [remindersEnabled])

  useEffect(() => {
    if (!remindersEnabled || notificationPermission !== 'granted') return undefined

    function checkDueItems() {
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const dueItems = [
        ...goals
          .filter(goal => goal.deadline && goal.deadline <= today && Number(goal.progress || 0) < 100)
          .map(goal => ({ id: `goal-${goal.id}`, name: goal.name, type: 'Goal' })),
        ...tasks
          .filter(task => task.deadline && task.deadline <= today && !task.completed)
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
  }, [goals, tasks, remindersEnabled, notificationPermission])

  async function enableReminders() {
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

  function saveUpdateFeed(e) {
    e.preventDefault()
    const bridge = window.TrexUpdateSettings
    if (!bridge) return
    if (!bridge.saveFeedUrl(updateFeedUrl.trim())) {
      setUpdateFeedback('Enter a valid HTTPS update feed address.')
      return
    }
    setUpdateFeedback(updateFeedUrl.trim() ? 'Update checks are on. Android will check about every six hours.' : 'Update checks are off.')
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

    setTasks(previous => [...previous, {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: taskName.trim(),
      goalId: taskGoalId,
      deadline: taskDeadline,
      completed: false
    }])
    setTaskName('')
    setTaskGoalId('')
    setTaskDeadline('')
  }

  function toggleTask(id) {
    setTasks(previous => previous.map(task =>
      task.id === id ? { ...task, completed: !task.completed } : task
    ))
  }

  const completed = goals.filter(g => Number(g.progress) >= 100).length
  const average = goals.length
    ? Math.round(goals.reduce((sum, g) => sum + (Number(g.progress) || 0), 0) / goals.length)
    : 0
  const completedTasks = tasks.filter(task => task.completed).length
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const upcomingDeadlines = [
    ...goals
      .filter(goal => goal.deadline && Number(goal.progress || 0) < 100)
      .map(goal => ({ id: `goal-${goal.id}`, name: goal.name, type: 'Goal', deadline: goal.deadline })),
    ...tasks
      .filter(task => task.deadline && !task.completed)
      .map(task => ({ id: `task-${task.id}`, name: task.name, type: 'Task', deadline: task.deadline }))
  ]
    .filter(item => item.deadline >= todayKey)
    .sort((first, second) => first.deadline.localeCompare(second.deadline))
    .slice(0, 5)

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

  function renderGoals() {
    return goals.map(goal => (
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

  function renderPage() {
    switch (activePage) {
      case 'Dashboard':
        return (
          <>
            <h1>Dashboard</h1>
            <p className="subtitle">Welcome back! Keep making progress.</p>

            <div className="stats dashboard-stats">
              <article className="stat-card">
                <p>Total Goals</p>
                <h2>{goals.length}</h2>
                <span>Goals you are tracking</span>
              </article>
              <article className="stat-card">
                <p>Completed Goals</p>
                <h2>{completed}</h2>
                <span>{goals.length - completed} still in progress</span>
              </article>
              <article className="stat-card progress-stat">
                <p>Overall Progress</p>
                <h2>{average}%</h2>
                <div className="progress-bar" role="progressbar" aria-label="Overall goal progress" aria-valuenow={average} aria-valuemin="0" aria-valuemax="100">
                  <div className="progress-fill" style={{ width: `${average}%` }} />
                </div>
              </article>
              <article className="stat-card">
                <p>Daily Tasks</p>
                <h2>{tasks.length}</h2>
                <span>Total tasks added</span>
              </article>
              <article className="stat-card">
                <p>Completed Tasks</p>
                <h2>{completedTasks}</h2>
                <span>{tasks.length - completedTasks} remaining</span>
              </article>
            </div>

            <section className="panel deadlines-panel">
              <div className="section-heading">
                <div>
                  <h2>Upcoming Deadlines</h2>
                  <p>Keep an eye on what is due next.</p>
                </div>
                <span className="deadline-count">{upcomingDeadlines.length}</span>
              </div>
              {upcomingDeadlines.length ? (
                <ul className="deadline-list">
                  {upcomingDeadlines.map(item => (
                    <li key={item.id}>
                      <div className="deadline-item-name">
                        <span className={`deadline-type ${item.type.toLowerCase()}`}>{item.type}</span>
                        <strong>{item.name}</strong>
                      </div>
                      <time dateTime={item.deadline}>{formatDeadline(item.deadline)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty deadline-empty">No upcoming deadlines. Add a due date to a goal or task to see it here.</p>
              )}
            </section>

            <div className="panel">
              <h2>Recent Goals</h2>
              {goals.length ? renderGoals() : (
                <p className="empty">No goals yet. Start by adding one!</p>
              )}
            </div>
          </>
        )




      case 'My Goals':
        return (
          <>
            <h1>My Goals</h1>
            <p className="subtitle">Set a goal and track your progress.</p>

            <form onSubmit={addGoal} className="add-form">
              <input
                value={goalName}
                onChange={e => setGoalName(e.target.value)}
                placeholder="What do you want to achieve?"
                required
              />

              <select
                value={goalCategory}
                onChange={e => setGoalCategory(e.target.value)}
              >
                <option value="Personal">Personal</option>
                <option value="Business">Business</option>
                <option value="Finance">Finance</option>
                <option value="Health">Health</option>
                <option value="Education">Education</option>
                <option value="Career">Career</option>
              </select>

              <select
                value={goalPriority}
                onChange={e => setGoalPriority(e.target.value)}
              >
                <option value="High">High Priority</option>
                <option value="Medium">Medium Priority</option>
                <option value="Low">Low Priority</option>
              </select>

              <input
                type="date"
                value={goalDeadline}
                onChange={e => setGoalDeadline(e.target.value)}
              />

              <button type="submit">+ Add Goal</button>
            </form>

            <section className="goal-list" aria-label="My goals">
              {goals.length ? renderGoals() : (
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
            <form onSubmit={addTask} className="add-form task-form">
              <input value={taskName} onChange={e => setTaskName(e.target.value)}
                placeholder="What do you need to do?" aria-label="Task name" required />
              <select value={taskGoalId} onChange={e => setTaskGoalId(e.target.value)} aria-label="Associated goal">
                <option value="">No goal linked</option>
                {goals.map(goal => <option key={goal.id} value={String(goal.id)}>{goal.name}</option>)}
              </select>
              <input type="date" value={taskDeadline} onChange={e => setTaskDeadline(e.target.value)} aria-label="Task due date" />
              <button type="submit">+ Add Task</button>
            </form>

            <section className="task-list" aria-label="Daily tasks">
              {tasks.length ? tasks.map(task => {
                const linkedGoal = goals.find(goal => String(goal.id) === String(task.goalId))
                return (
                  <article className={`task-card${task.completed ? ' completed' : ''}`} key={task.id}>
                    <label className="task-check">
                      <input type="checkbox" checked={task.completed} onChange={() => toggleTask(task.id)}
                        aria-label={`${task.completed ? 'Mark incomplete' : 'Mark complete'}: ${task.name}`} />
                      <span>{task.name}</span>
                    </label>
                    <div className="task-meta">
                      {linkedGoal && <span className="category">Goal: {linkedGoal.name}</span>}
                      {task.deadline && <span className="deadline">Due: {task.deadline}</span>}
                    </div>
                    <button type="button" className="task-delete"
                      onClick={() => setTasks(previous => previous.filter(item => item.id !== task.id))}
                      aria-label={`Delete ${task.name}`}>Delete</button>
                  </article>
                )
              }) : <p className="empty task-empty">No tasks yet. Add a task to get started.</p>}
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
              <p>Get a browser notification when unfinished tasks or goals are due or overdue.</p>
              <p className="notification-note">The app checks for reminders while it is open. Your browser must allow notifications for this site.</p>
              <div className="notification-controls">
                <span className={`notification-status ${remindersEnabled && notificationPermission === 'granted' ? 'enabled' : ''}`}>
                  {notificationPermission === 'unsupported' ? 'Notifications unavailable in this browser' : remindersEnabled && notificationPermission === 'granted' ? 'Reminders are on' : notificationPermission === 'denied' ? 'Notifications blocked by browser' : 'Reminders are off'}
                </span>
                {remindersEnabled && notificationPermission === 'granted' ? (
                  <button type="button" className="reminder-button secondary" onClick={disableReminders}>Turn reminders off</button>
                ) : (
                  <button type="button" className="reminder-button" onClick={enableReminders} disabled={notificationPermission === 'unsupported'}>Enable notifications</button>
                )}
              </div>
              {reminderFeedback && <p className="reminder-feedback" role="status">{reminderFeedback}</p>}
            </div>
            {window.TrexUpdateSettings && <div className="panel update-settings">
              <h2>App Updates</h2>
              <p>Get a phone notification when a newer Trex Goal Tracker version is available.</p>
              <form onSubmit={saveUpdateFeed}>
                <label htmlFor="update-feed-url">Update feed address</label>
                <input id="update-feed-url" type="url" inputMode="url" placeholder="https://raw.githubusercontent.com/…/latest.json" value={updateFeedUrl} onChange={event => setUpdateFeedUrl(event.target.value)} />
                <div className="notification-controls">
                  <button type="submit" className="reminder-button">Save update settings</button>
                  {updateFeedUrl && <button type="button" className="reminder-button secondary" onClick={() => { setUpdateFeedUrl(''); window.TrexUpdateSettings.saveFeedUrl(''); setUpdateFeedback('Update checks are off.') }}>Turn off updates</button>}
                </div>
              </form>
              {updateFeedback && <p className="reminder-feedback" role="status">{updateFeedback}</p>}
              <p className="notification-note">Android checks while connected to the internet. Checks can be delayed by battery settings. Allow notifications when Android asks.</p>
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
              <p>Version 1.2.0</p>
              <p>Your goals are currently saved in this browser.</p>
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

      <main className="main-content">
        {renderPage()}
      </main>
    </div>
  )
}

export default App
