import React, { useState } from 'react';
import {
  Cpu,
  Layers,
  Activity,
  Plus,
  Trash2,
  Code2,
  Copy,
  Clock,
  ArrowRightLeft,
  ShieldCheck,
  Zap,
  Sliders,
  X,
  FileCode,
  Sparkles,
  Globe,
  Volume2,
  Info,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  CheckCircle,
  Lock,
  RefreshCw,
  HelpCircle,
  ExternalLink,
  SlidersHorizontal,
  Bookmark,
} from 'lucide-react';
import { Button } from '../common/Button';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import { useRTOSStore, RTOS_PRESETS } from '../../stores/rtosStore';
import {
  RTOSTaskItem,
  RTOSCoreId,
  RTOSTaskCategory,
  RTOSQueueItem,
  RTOSMutexItem,
  RTOSMutexType,
  RTOSDelayType,
} from '../../types/rtos';
import { notificationService } from '../../services/notificationService';
import { writeClipboardText } from '../../utils/clipboard';

export const RTOSStudio: React.FC = () => {
  const {
    tasks,
    queues,
    mutexes,
    telemetry,
    selectedPreset,
    taskModalOpen,
    setTaskModalOpen,
    queueModalOpen,
    setQueueModalOpen,
    mutexModalOpen,
    setMutexModalOpen,
    codeExportModalOpen,
    setCodeExportModalOpen,
    editingTask,
    editingQueue,
    editingMutex,
    addTask,
    updateTask,
    deleteTask,
    toggleTask,
    moveTaskToCore,
    addQueue,
    updateQueue,
    deleteQueue,
    addMutex,
    updateMutex,
    deleteMutex,
    applyPreset,
    getSafetyAnalysis,
    generateCppCode,
    generateHeaderCode,
    generateSimpleEasyRtosCode,
    injectIntoProject,
  } = useRTOSStore();

  const [mode, setMode] = useState<'simple' | 'advanced'>('simple');
  const [activeTab, setActiveTab] = useState<'pipeline' | 'tasks' | 'ipc' | 'safety' | 'guide'>('pipeline');
  const [codeType, setCodeType] = useState<'cpp' | 'header' | 'easy'>('cpp');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [coreFilter, setCoreFilter] = useState<number | 'all'>('all');
  const [explanationOpen, setExplanationOpen] = useState(true);
  const [isInjecting, setIsInjecting] = useState(false);

  const core0Tasks = tasks.filter((t) => t.core === 0);
  const core1Tasks = tasks.filter((t) => t.core === 1);
  const unpinnedTasks = tasks.filter((t) => t.core === -1);

  const safety = getSafetyAnalysis();

  const filteredTasks = tasks.filter((t) => {
    if (coreFilter !== 'all' && t.core !== coreFilter) return false;
    if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
    return true;
  });

  const copyGeneratedCode = () => {
    let code = '';
    if (codeType === 'cpp') code = generateCppCode();
    else if (codeType === 'header') code = generateHeaderCode();
    else code = generateSimpleEasyRtosCode();

    const filename = codeType === 'cpp' ? 'rtos_scheduler.cpp' : codeType === 'header' ? 'rtos_scheduler.h' : 'easy_rtos.ino';
    void writeClipboardText(code).then((ok) => {
      if (ok) notificationService.success(`Copied ${filename} to clipboard!`);
      else notificationService.error(`Could not copy ${filename}`);
    });
  };

  const handleInjectProject = async () => {
    setIsInjecting(true);
    try {
      const success = await injectIntoProject();
      if (success) {
        setCodeExportModalOpen(false);
      }
    } finally {
      setIsInjecting(false);
    }
  };

  return (
    <div className="sidebar-panel-shell" style={{ backgroundColor: 'var(--bg-sidebar)' }}>
      <SidebarViewHeader
        title="FREERTOS STUDIO"
        badge="ESP32 SMP"
        actions={
          <>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={() => setCodeExportModalOpen(true)}
              title="View & Export Generated C++ FreeRTOS Code"
            >
              <Code2 size={13} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={() => setTaskModalOpen(true, null)}
              title="Add New Pinned Task"
            >
              <Plus size={14} />
            </button>
          </>
        }
      />

      <div className="sidebar-panel-scroll" style={{ backgroundColor: 'var(--bg-main)' }}>
      {/* ========================================================= */}
      {/* 1. TOP TELEMETRY DASHBOARD */}
      {/* ========================================================= */}
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid var(--border-primary)',
          backgroundColor: 'var(--bg-panel)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >

        {/* Preset Selector Dropdown */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
            Architecture Preset:
          </span>
          <select
            value={selectedPreset}
            onChange={(e) => applyPreset(e.target.value)}
            style={{
              flex: '1 1 160px',
              minWidth: 0,
              padding: '3px 6px',
              fontSize: '11px',
              backgroundColor: 'var(--bg-main)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-secondary)',
              borderRadius: '4px',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            {RTOS_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.targetLevel}] {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Beginner vs Advanced Mode Toggle */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '2px',
            backgroundColor: 'var(--bg-main)',
            borderRadius: '6px',
            padding: '2px',
            border: '1px solid var(--border-secondary)',
          }}
        >
          <button
            onClick={() => setMode('simple')}
            style={{
              flex: '1 1 140px',
              padding: '4px 8px',
              border: 'none',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              textAlign: 'center',
              backgroundColor: mode === 'simple' ? 'var(--accent-primary)' : 'transparent',
              color: mode === 'simple' ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
              transition: 'all 120ms ease',
            }}
          >
            <Sparkles size={12} style={{ flexShrink: 0 }} />
            Beginner Mode (Visual 2-Worker)
          </button>
          <button
            onClick={() => setMode('advanced')}
            style={{
              flex: '1 1 140px',
              padding: '4px 8px',
              border: 'none',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              textAlign: 'center',
              backgroundColor: mode === 'advanced' ? 'var(--accent-primary)' : 'transparent',
              color: mode === 'advanced' ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
              transition: 'all 120ms ease',
            }}
          >
            <Sliders size={12} style={{ flexShrink: 0 }} />
            Advanced (SMP / IPC / RTOS)
          </button>
        </div>

        {/* Dual-Core Hardware Load Gauges */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '8px',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-secondary)',
            borderRadius: '6px',
            padding: '8px 10px',
          }}
        >
          {/* Core 0: PRO_CPU (Protocol / Network) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
              <span style={{ fontWeight: 700, color: 'var(--info)' }}>Core 0 (PRO_CPU)</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{telemetry.core0CpuPercent}%</span>
            </div>
            <div style={{ height: '5px', backgroundColor: 'var(--bg-hover)', borderRadius: '3px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${telemetry.core0CpuPercent}%`,
                  backgroundColor: 'var(--info)',
                  borderRadius: '3px',
                }}
              />
            </div>
            <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
              {core0Tasks.filter((t) => t.enabled).length} Tasks • Cellular 4G / Cloud
            </span>
          </div>

          {/* Core 1: APP_CPU (Application / Real-Time) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
              <span style={{ fontWeight: 700, color: 'var(--success)' }}>Core 1 (APP_CPU)</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{telemetry.core1CpuPercent}%</span>
            </div>
            <div style={{ height: '5px', backgroundColor: 'var(--bg-hover)', borderRadius: '3px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${telemetry.core1CpuPercent}%`,
                  backgroundColor: 'var(--success)',
                  borderRadius: '3px',
                }}
              />
            </div>
            <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
              {core1Tasks.filter((t) => t.enabled).length} Tasks • Audio / UI / Sensors
            </span>
          </div>
        </div>

        {/* Navigation Tabs (Advanced & Beginner) */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '3px',
            borderBottom: '1px solid var(--border-secondary)',
            paddingBottom: '4px',
          }}
        >
          {[
            { id: 'pipeline', label: 'Architecture Map', icon: <Layers size={11} /> },
            { id: 'tasks', label: `Tasks (${tasks.length})`, icon: <Activity size={11} /> },
            { id: 'ipc', label: `IPC (${queues.length + mutexes.length})`, icon: <ArrowRightLeft size={11} /> },
            { id: 'safety', label: 'Safety Analyzer', icon: <ShieldCheck size={11} /> },
            { id: 'guide', label: 'RTOS Guide', icon: <HelpCircle size={11} /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                flex: '1 1 auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                padding: '5px 8px',
                fontSize: '10.5px',
                whiteSpace: 'nowrap',
                fontWeight: activeTab === tab.id ? 700 : 500,
                border: 'none',
                borderBottom: activeTab === tab.id ? '2px solid var(--accent-primary)' : '2px solid transparent',
                backgroundColor: activeTab === tab.id ? 'var(--bg-hover)' : 'transparent',
                color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                borderRadius: '4px 4px 0 0',
                cursor: 'pointer',
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. TAB CONTENT PANELS */}
      {/* ========================================================= */}
      <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {/* ========================================================= */}
        {/* TAB 1: VISUAL ARCHITECTURE MAP (Side-by-side Dual Core)   */}
        {/* ========================================================= */}
        {activeTab === 'pipeline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Beginner Explainer Callout */}
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--info) 9%, transparent)',
                border: '1px solid color-mix(in srgb, var(--info) 28%, transparent)',
                borderRadius: '6px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
                onClick={() => setExplanationOpen(!explanationOpen)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Info size={13} color="var(--info)" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Why Dual-Core Architecture Matters in Embedded Systems
                  </span>
                </div>
                {explanationOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </div>

              {explanationOpen && (
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: 1.4, marginTop: '4px' }}>
                  Standard Arduino <code style={{ color: 'var(--warning)' }}>loop()</code> runs in a single thread: if a 4G
                  cloud request or WiFi takes 2 seconds to respond, audio playback and buttons freeze.
                  <br />
                  <strong>With FreeRTOS Dual-Core SMP:</strong>
                  <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                    <li>
                      <strong style={{ color: 'var(--info)' }}>Core 0 (PRO_CPU):</strong> Handles high-latency tasks
                      (Cellular LTE, WiFi, MQTT, JSON serialization).
                    </li>
                    <li>
                      <strong style={{ color: 'var(--success)' }}>Core 1 (APP_CPU):</strong> Handles deterministic, real-time
                      tasks (Audio I2S DMA, PWM breathing, physical button debounce).
                    </li>
                    <li>
                      <strong style={{ color: 'var(--accent-bright)' }}>Queues &amp; Mutexes:</strong> Safely pass data between cores
                      with zero memory corruption.
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* Side-by-Side Dual-Core Architecture View */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              {/* Core 0 Column */}
              <div
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  border: '1px solid color-mix(in srgb, var(--info) 35%, transparent)',
                  borderRadius: '6px',
                  padding: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Globe size={14} color="var(--info)" />
                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--info)' }}>
                      CORE 0: PRO_CPU
                    </span>
                  </div>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                    {core0Tasks.length} Pinned Tasks
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {core0Tasks.map((t) => (
                    <TaskMiniCard
                      key={t.id}
                      task={t}
                      mode={mode}
                      onToggle={() => toggleTask(t.id)}
                      onMove={() => moveTaskToCore(t.id, 1)}
                      onEdit={() => setTaskModalOpen(true, t)}
                    />
                  ))}
                  {core0Tasks.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '16px 8px', fontSize: '11px', color: 'var(--text-muted)' }}>
                      No tasks assigned to Core 0
                    </div>
                  )}
                </div>
              </div>

              {/* Core 1 Column */}
              <div
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  border: '1px solid color-mix(in srgb, var(--success) 35%, transparent)',
                  borderRadius: '6px',
                  padding: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Volume2 size={14} color="var(--success)" />
                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--success)' }}>
                      CORE 1: APP_CPU
                    </span>
                  </div>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                    {core1Tasks.length} Pinned Tasks
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {core1Tasks.map((t) => (
                    <TaskMiniCard
                      key={t.id}
                      task={t}
                      mode={mode}
                      onToggle={() => toggleTask(t.id)}
                      onMove={() => moveTaskToCore(t.id, 0)}
                      onEdit={() => setTaskModalOpen(true, t)}
                    />
                  ))}
                  {core1Tasks.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '16px 8px', fontSize: '11px', color: 'var(--text-muted)' }}>
                      No tasks assigned to Core 1
                    </div>
                  )}
                </div>
              </div>
            </div>

            {unpinnedTasks.length > 0 && (
              <div
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: '6px',
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    UNPINNED TASKS (ANY CORE / DYNAMIC)
                  </span>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{unpinnedTasks.length} Tasks</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {unpinnedTasks.map((t) => (
                    <TaskMiniCard
                      key={t.id}
                      task={t}
                      mode={mode}
                      onToggle={() => toggleTask(t.id)}
                      onMove={() => moveTaskToCore(t.id, 1)}
                      onEdit={() => setTaskModalOpen(true, t)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Inter-Core IPC Bridge Summary */}
            <div
              style={{
                backgroundColor: 'var(--bg-panel)',
                border: '1px solid var(--border-secondary)',
                borderRadius: '6px',
                padding: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ArrowRightLeft size={13} color="var(--accent-bright)" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    INTER-CORE IPC BRIDGES (Cross-Core FIFO Queues & Mutexes)
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    onClick={() => setQueueModalOpen(true, null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-bright)',
                      fontSize: '10px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    + Queue
                  </button>
                  <span style={{ color: 'var(--text-muted)' }}>•</span>
                  <button
                    onClick={() => setMutexModalOpen(true, null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-bright)',
                      fontSize: '10px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    + Mutex
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px' }}>
                {queues.map((q) => (
                  <div
                    key={q.id}
                    style={{
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-secondary)',
                      borderRadius: '4px',
                      padding: '6px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: '10px', fontWeight: 700, color: 'var(--accent-bright)' }}>
                        {q.name}
                      </span>
                      <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
                        Core {q.sourceCore} ➔ Core {q.targetCore}
                      </span>
                    </div>
                    <span style={{ fontSize: '9px', color: 'var(--text-secondary)' }}>
                      Depth: {q.length} • Type: <code style={{ color: 'var(--syntax-variable)' }}>{q.itemType}</code>
                    </span>
                  </div>
                ))}

                {mutexes.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-secondary)',
                      borderRadius: '4px',
                      padding: '6px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: '10px', fontWeight: 700, color: 'var(--success)' }}>
                        {m.name}
                      </span>
                      <span
                        style={{
                          fontSize: '8px',
                          fontWeight: 700,
                          padding: '1px 3px',
                          borderRadius: '2px',
                          backgroundColor: 'color-mix(in srgb, var(--success) 12%, transparent)',
                          color: 'var(--success)',
                        }}
                      >
                        {m.type?.toUpperCase() || 'MUTEX'}
                      </span>
                    </div>
                    <span style={{ fontSize: '9px', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m.description}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: TASKS & SCHEDULING (Card List with CRUD)          */}
        {/* ========================================================= */}
        {activeTab === 'tasks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Filter Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>Filter Core:</span>
                <select
                  value={coreFilter}
                  onChange={(e) => setCoreFilter(e.target.value === 'all' ? 'all' : parseInt(e.target.value, 10))}
                  style={{
                    fontSize: '11px',
                    backgroundColor: 'var(--bg-panel)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: '4px',
                    padding: '2px 6px',
                  }}
                >
                  <option value="all">All Cores</option>
                  <option value={0}>Core 0 (PRO_CPU)</option>
                  <option value={1}>Core 1 (APP_CPU)</option>
                  <option value={-1}>No Affinity</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>Category:</span>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{
                    fontSize: '11px',
                    backgroundColor: 'var(--bg-panel)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: '4px',
                    padding: '2px 6px',
                  }}
                >
                  <option value="all">All Categories</option>
                  <option value="network">Network / LTE</option>
                  <option value="audio">Audio / DSP</option>
                  <option value="sensor">Sensors</option>
                  <option value="ui">UI / LEDs</option>
                  <option value="telemetry">Telemetry</option>
                  <option value="system">System</option>
                </select>
              </div>
            </div>

            {/* Tasks Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filteredTasks.map((task) => (
                <TaskDetailedCard
                  key={task.id}
                  task={task}
                  mode={mode}
                  onToggle={() => toggleTask(task.id)}
                  onDelete={() => deleteTask(task.id)}
                  onEdit={() => setTaskModalOpen(true, task)}
                  onMoveCore={(c) => moveTaskToCore(task.id, c)}
                />
              ))}

              {filteredTasks.length === 0 && (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '30px 10px',
                    backgroundColor: 'var(--bg-panel)',
                    borderRadius: '6px',
                    border: '1px dashed var(--border-secondary)',
                  }}
                >
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    No tasks match the selected filter.
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: IPC MANAGEMENT (Queues, Mutexes, Notifications)     */}
        {/* ========================================================= */}
        {activeTab === 'ipc' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Queues Section */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ArrowRightLeft size={13} color="var(--accent-bright)" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    INTER-CORE FIFO QUEUES ({queues.length})
                  </span>
                </div>
                <button
                  onClick={() => setQueueModalOpen(true, null)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    backgroundColor: 'color-mix(in srgb, var(--accent-bright) 15%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--accent-bright) 32%, transparent)',
                    borderRadius: '4px',
                    color: 'var(--accent-bright)',
                    fontSize: '10px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={11} />
                  <span>Create Queue</span>
                </button>
              </div>

              {queues.map((q) => (
                <div
                  key={q.id}
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: '6px',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 700, color: 'var(--accent-bright)' }}>
                        {q.name}
                      </span>
                      <span
                        style={{
                          fontSize: '9px',
                          padding: '1px 4px',
                          borderRadius: '3px',
                          backgroundColor: 'var(--bg-hover)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        Core {q.sourceCore} ➔ Core {q.targetCore}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        onClick={() => setQueueModalOpen(true, q)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '10px' }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteQueue(q.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--error)')}
                        onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>

                  <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>
                    Buffer Depth: <strong>{q.length}</strong> items • Data Type: <code style={{ color: 'var(--syntax-variable)' }}>{q.itemType}</code>
                  </div>
                  <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.3 }}>
                    {q.description}
                  </p>
                </div>
              ))}
            </div>

            {/* Mutexes Section */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Lock size={13} color="var(--success)" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    THREAD-SAFE MUTEXES & SEMAPHORES ({mutexes.length})
                  </span>
                </div>
                <button
                  onClick={() => setMutexModalOpen(true, null)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    backgroundColor: 'color-mix(in srgb, var(--success) 15%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--success) 32%, transparent)',
                    borderRadius: '4px',
                    color: 'var(--success)',
                    fontSize: '10px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={11} />
                  <span>Create Mutex</span>
                </button>
              </div>

              {mutexes.map((m) => (
                <div
                  key={m.id}
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: '6px',
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 700, color: 'var(--success)' }}>
                        {m.name}
                      </span>
                      <span
                        style={{
                          fontSize: '8px',
                          fontWeight: 700,
                          padding: '1px 4px',
                          borderRadius: '3px',
                          backgroundColor: 'color-mix(in srgb, var(--success) 12%, transparent)',
                          color: 'var(--success)',
                        }}
                      >
                        {m.type?.toUpperCase() || 'MUTEX'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        onClick={() => setMutexModalOpen(true, m)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '10px' }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteMutex(m.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--error)')}
                        onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>

                  <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.3 }}>
                    {m.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: MEMORY & SAFETY ANALYZER (Anti-Crash Verification) */}
        {/* ========================================================= */}
        {activeTab === 'safety' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Status Summary Banner */}
            <div
              style={{
                backgroundColor:
                  safety.status === 'safe'
                    ? 'rgba(52, 211, 153, 0.1)'
                    : safety.status === 'warning'
                    ? 'rgba(251, 191, 36, 0.1)'
                    : 'rgba(239, 68, 68, 0.1)',
                border: `1px solid ${
                  safety.status === 'safe'
                    ? 'rgba(52, 211, 153, 0.3)'
                    : safety.status === 'warning'
                    ? 'rgba(251, 191, 36, 0.3)'
                    : 'rgba(239, 68, 68, 0.3)'
                }`,
                borderRadius: '6px',
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              {safety.status === 'safe' ? (
                <CheckCircle size={18} color="var(--success)" />
              ) : (
                <AlertTriangle size={18} color={safety.status === 'warning' ? 'var(--warning)' : 'var(--error)'} />
              )}
              <div>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', display: 'block' }}>
                  {safety.status === 'safe'
                    ? 'FreeRTOS Architecture Verified: Safe'
                    : safety.status === 'warning'
                    ? 'Safety Warnings Detected'
                    : 'Critical Stack / Priority Risk Detected'}
                </span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  Total Stack Committed: {(safety.totalAllocatedStackBytes / 1024).toFixed(1)} KB across{' '}
                  {tasks.filter((t) => t.enabled).length} active tasks
                </span>
              </div>
            </div>

            {/* Warnings list */}
            {safety.warnings.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--warning)' }}>
                  Stack & Memory Warnings:
                </span>
                {safety.warnings.map((w, idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderLeft: '3px solid var(--warning)',
                      padding: '8px 10px',
                      borderRadius: '0 4px 4px 0',
                      fontSize: '11px',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.35,
                    }}
                  >
                    {w}
                  </div>
                ))}
              </div>
            )}

            {/* Recommendations */}
            {safety.recommendations.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--info)' }}>
                  Watchdog & Real-Time Best Practices:
                </span>
                {safety.recommendations.map((r, idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderLeft: '3px solid var(--info)',
                      padding: '8px 10px',
                      borderRadius: '0 4px 4px 0',
                      fontSize: '11px',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.35,
                    }}
                  >
                    {r}
                  </div>
                ))}
              </div>
            )}

            {/* Priority Inversion Report */}
            {safety.priorityInversionRisks.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-bright)' }}>
                  Priority Inheritance Protections:
                </span>
                {safety.priorityInversionRisks.map((p, idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderLeft: '3px solid var(--accent-bright)',
                      padding: '8px 10px',
                      borderRadius: '0 4px 4px 0',
                      fontSize: '11px',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.35,
                    }}
                  >
                    {p}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 5: FREERTOS INTERACTIVE GUIDE & TUTORIAL             */}
        {/* ========================================================= */}
        {activeTab === 'guide' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <GuideCard
              title="1. What is FreeRTOS & Preemption?"
              content="FreeRTOS is a Real-Time Operating System. Unlike Arduino's delay(), FreeRTOS lets the processor switch between multiple tasks in microseconds without wasting clock cycles. A higher priority task immediately preempts (pauses) a lower priority task."
            />
            <GuideCard
              title="2. The Dual-Core Rule for ESP32"
              content="Core 0 (PRO_CPU) runs WiFi, Bluetooth, and cellular LTE stacks. Core 1 (APP_CPU) runs user application code like audio synthesis and button reading. Pinning real-time code to Core 1 guarantees glitch-free playback even if Core 0 experiences cloud packet loss."
            />
            <GuideCard
              title="3. Queue vs Mutex vs Task Notification"
              content="Use a Queue when you need to send structured data (e.g. sensor structs) between cores. Use a Mutex when multiple tasks read/write the same global variable. Use Task Notifications for ultra-fast, zero-memory boolean flags and event pulses."
            />
            <GuideCard
              title="4. vTaskDelayUntil vs vTaskDelay"
              content="vTaskDelay(10ms) delays 10ms after the task finishes execution (causes drift). vTaskDelayUntil(&lastTime, 10ms) guarantees an exact 100Hz frequency with zero cumulative drift, vital for audio DSP and control loops."
            />
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* 3. MODALS (Task Form, Queue Form, Mutex Form, Code Export)*/}
      {/* ========================================================= */}

      {/* Task Creation & Edit Modal */}
      {taskModalOpen && (
        <TaskFormModal
          task={editingTask}
          queues={queues}
          mutexes={mutexes}
          onClose={() => setTaskModalOpen(false, null)}
          onSave={(taskData) => {
            if (editingTask) {
              updateTask(editingTask.id, taskData);
            } else {
              addTask(taskData);
            }
            setTaskModalOpen(false, null);
          }}
        />
      )}

      {/* Queue Modal */}
      {queueModalOpen && (
        <QueueFormModal
          queue={editingQueue}
          onClose={() => setQueueModalOpen(false, null)}
          onSave={(queueData) => {
            if (editingQueue) {
              updateQueue(editingQueue.id, queueData);
            } else {
              addQueue(queueData);
            }
            setQueueModalOpen(false, null);
          }}
        />
      )}

      {/* Mutex Modal */}
      {mutexModalOpen && (
        <MutexFormModal
          mutex={editingMutex}
          onClose={() => setMutexModalOpen(false, null)}
          onSave={(mutexData) => {
            if (editingMutex) {
              updateMutex(editingMutex.id, mutexData);
            } else {
              addMutex(mutexData);
            }
            setMutexModalOpen(false, null);
          }}
        />
      )}

      {/* Code Export & Project Injection Modal */}
      {codeExportModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
          onClick={() => setCodeExportModalOpen(false)}
        >
          <div
            style={{
              width: '740px',
              maxWidth: 'calc(100vw - 24px)',
              maxHeight: '90vh',
              backgroundColor: 'var(--bg-sidebar)',
              border: '1px solid var(--border-primary)',
              borderRadius: '8px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              overflow: 'hidden',
              boxShadow: '0 16px 48px rgba(0,0,0,0.85)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Code2 size={18} color="var(--accent-bright)" />
                <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Production FreeRTOS Dual-Core Firmware Code
                </span>
              </div>
              <button
                onClick={() => setCodeExportModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', flexShrink: 0 }}>
              <button
                onClick={() => setCodeType('cpp')}
                style={{
                  padding: '5px 12px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: codeType === 'cpp' ? 'var(--accent-primary)' : 'var(--bg-main)',
                  color: codeType === 'cpp' ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                rtos_scheduler.cpp
              </button>
              <button
                onClick={() => setCodeType('header')}
                style={{
                  padding: '5px 12px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: codeType === 'header' ? 'var(--accent-primary)' : 'var(--bg-main)',
                  color: codeType === 'header' ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                rtos_scheduler.h
              </button>
              <button
                onClick={() => setCodeType('easy')}
                style={{
                  padding: '5px 12px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: codeType === 'easy' ? 'var(--accent-primary)' : 'var(--bg-main)',
                  color: codeType === 'easy' ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                easy_rtos.ino (2-Line Beginner)
              </button>
            </div>

            <textarea
              readOnly
              value={codeType === 'cpp' ? generateCppCode() : codeType === 'header' ? generateHeaderCode() : generateSimpleEasyRtosCode()}
              rows={18}
              style={{
                width: '100%',
                flex: 1,
                minHeight: '160px',
                backgroundColor: 'var(--bg-main)',
                border: '1px solid var(--border-primary)',
                borderRadius: '6px',
                padding: '12px',
                fontFamily: 'var(--font-code)',
                fontSize: '11px',
                color: 'var(--syntax-variable)',
                resize: 'none',
                outline: 'none',
                lineHeight: 1.45,
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', flexShrink: 0 }}>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Target: ESP32-WROOM / ESP32-S3 Dual-Core SMP
              </span>

              <div style={{ display: 'flex', gap: '8px' }}>
                <Button variant="secondary" onClick={() => setCodeExportModalOpen(false)}>
                  Close
                </Button>
                <Button variant="secondary" icon={<Copy size={13} />} onClick={copyGeneratedCode}>
                  Copy Code
                </Button>
                <Button variant="primary" loading={isInjecting} disabled={isInjecting} icon={<ExternalLink size={13} />} onClick={handleInjectProject}>
                  Inject into Project (src & include)
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

// ============================================================================
// SUB-COMPONENTS
// ============================================================================

const TaskMiniCard: React.FC<{
  task: RTOSTaskItem;
  mode: 'simple' | 'advanced';
  onToggle: () => void;
  onMove: () => void;
  onEdit: () => void;
}> = ({ task, mode, onToggle, onMove, onEdit }) => {
  return (
    <div
      style={{
        backgroundColor: 'var(--bg-main)',
        border: '1px solid var(--border-secondary)',
        borderRadius: '5px',
        padding: '7px 9px',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        opacity: task.enabled ? 1 : 0.5,
        cursor: 'pointer',
      }}
      onClick={onEdit}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <div
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: task.enabled ? (task.core === 0 ? 'var(--info)' : 'var(--success)') : 'var(--text-muted)',
            }}
          />
          <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {task.name}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} onClick={(e) => e.stopPropagation()}>
          <button
            onClick={onMove}
            title={`Move to Core ${task.core === 0 ? 1 : 0}`}
            style={{
              background: 'none',
              border: '1px solid var(--border-primary)',
              borderRadius: '3px',
              padding: '1px 4px',
              fontSize: '9px',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            ⇄ C{task.core === 0 ? '1' : '0'}
          </button>
          <input
            type="checkbox"
            checked={task.enabled}
            onChange={onToggle}
            title={task.enabled ? 'Pause task' : 'Resume task'}
            style={{ cursor: 'pointer' }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '9px', color: 'var(--text-muted)' }}>
        <span>Every {task.periodMs}ms</span>
        <span>•</span>
        <span>Pri {task.priority}</span>
        {mode === 'advanced' && (
          <>
            <span>•</span>
            <span>{task.stackDepthBytes}B</span>
            {task.wdtEnabled && <span style={{ color: 'var(--warning)' }}>• WDT</span>}
          </>
        )}
      </div>
    </div>
  );
};

const TaskDetailedCard: React.FC<{
  task: RTOSTaskItem;
  mode: 'simple' | 'advanced';
  onToggle: () => void;
  onDelete: () => void;
  onEdit: () => void;
  onMoveCore: (c: RTOSCoreId) => void;
}> = ({ task, mode, onToggle, onDelete, onEdit, onMoveCore }) => {
  return (
    <div
      style={{
        backgroundColor: 'var(--bg-panel)',
        border: '1px solid var(--border-secondary)',
        borderRadius: '6px',
        padding: '10px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        opacity: task.enabled ? 1 : 0.6,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          <div
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: task.enabled ? (task.core === 0 ? 'var(--info)' : task.core === 1 ? 'var(--success)' : 'var(--accent-bright)') : 'var(--text-muted)',
            }}
          />
          <span style={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {task.name}
          </span>
          <span
            style={{
              fontSize: '9px',
              fontWeight: 700,
              padding: '1px 5px',
              borderRadius: '3px',
              backgroundColor: task.core === 0 ? 'color-mix(in srgb, var(--info) 15%, transparent)' : 'color-mix(in srgb, var(--success) 15%, transparent)',
              color: task.core === 0 ? 'var(--info)' : 'var(--success)',
            }}
          >
            Core {task.core === -1 ? 'ANY' : task.core}
          </span>
          <span
            style={{
              fontSize: '9px',
              fontWeight: 700,
              padding: '1px 5px',
              borderRadius: '3px',
              backgroundColor: 'var(--bg-hover)',
              color: 'var(--text-secondary)',
            }}
          >
            Priority {task.priority}
          </span>
          {task.delayType === 'vTaskDelayUntil' && (
            <span
              style={{
                fontSize: '8px',
                fontWeight: 700,
                padding: '1px 4px',
                borderRadius: '2px',
                backgroundColor: 'color-mix(in srgb, var(--accent-bright) 15%, transparent)',
                color: 'var(--accent-bright)',
              }}
            >
              Jitter-Free
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            onClick={() => onMoveCore(task.core === 0 ? 1 : 0)}
            title={`Move to Core ${task.core === 0 ? 1 : 0}`}
            style={{
              background: 'none',
              border: '1px solid var(--border-primary)',
              borderRadius: '3px',
              padding: '2px 6px',
              fontSize: '10px',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            Move to Core {task.core === 0 ? '1' : '0'}
          </button>
          <button
            onClick={onEdit}
            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '11px', cursor: 'pointer' }}
          >
            Edit
          </button>
          <input type="checkbox" checked={task.enabled} onChange={onToggle} style={{ cursor: 'pointer' }} />
          <button
            onClick={onDelete}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--error)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '10px', color: 'var(--text-muted)' }}>
        <span>Stack: {task.stackDepthBytes} bytes</span>
        <span>•</span>
        <span>Period: {task.periodMs} ms</span>
        <span>•</span>
        <span>Load: ~{task.cpuLoadPercent}%</span>
        {task.useQueue && <span style={{ color: 'var(--accent-bright)' }}>• Queue: {task.queueName}</span>}
        {task.useMutex && <span style={{ color: 'var(--success)' }}>• Mutex: {task.mutexName}</span>}
      </div>

      <p style={{ fontSize: '10px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.35 }}>
        {task.description}
      </p>
    </div>
  );
};

const GuideCard: React.FC<{ title: string; content: string }> = ({ title, content }) => {
  return (
    <div
      style={{
        backgroundColor: 'var(--bg-panel)',
        border: '1px solid var(--border-secondary)',
        borderRadius: '6px',
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
      }}
    >
      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
        {title}
      </span>
      <p style={{ fontSize: '10px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
        {content}
      </p>
    </div>
  );
};

// ============================================================================
// MODAL FORMS (Tasks, Queues, Mutexes)
// ============================================================================

const TaskFormModal: React.FC<{
  task: RTOSTaskItem | null;
  queues: RTOSQueueItem[];
  mutexes: RTOSMutexItem[];
  onClose: () => void;
  onSave: (task: Omit<RTOSTaskItem, 'id' | 'cpuLoadPercent' | 'state'>) => void;
}> = ({ task, queues, mutexes, onClose, onSave }) => {
  const [name, setName] = useState(task?.name || 'Task_SensorSampler');
  const [core, setCore] = useState<RTOSCoreId>(task?.core ?? 1);
  const [priority, setPriority] = useState(task?.priority || 3);
  const [stackBytes, setStackBytes] = useState(task?.stackDepthBytes || 4096);
  const [periodMs, setPeriodMs] = useState(task?.periodMs || 20);
  const [delayType, setDelayType] = useState<RTOSDelayType>(task?.delayType || 'vTaskDelay');
  const [wdtEnabled, setWdtEnabled] = useState(task?.wdtEnabled ?? true);
  const [description, setDescription] = useState(task?.description || 'Periodic dual-core sensor task');
  const [category, setCategory] = useState<RTOSTaskCategory>(task?.category || 'sensor');

  const handleSubmit = () => {
    if (!name.trim()) {
      notificationService.warning('Task name is required');
      return;
    }
    const cleanName = name.trim().replace(/[^a-zA-Z0-9_]/g, '');
    if (!cleanName) {
      notificationService.warning('Task name must contain letters, numbers, or underscores');
      return;
    }
    onSave({
      name: cleanName,
      functionName: `v${cleanName}`,
      core,
      priority: Number.isFinite(priority) ? Math.min(24, Math.max(0, priority)) : 3,
      stackDepthBytes: Number.isFinite(stackBytes) ? stackBytes : 4096,
      periodMs: Number.isFinite(periodMs) ? Math.max(1, periodMs) : 20,
      delayType,
      wdtEnabled,
      category,
      description,
      enabled: task?.enabled ?? true,
      useQueue: task?.useQueue ?? false,
      queueName: task?.queueName,
      useMutex: task?.useMutex ?? false,
      mutexName: task?.mutexName,
    });
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '480px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: '8px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxShadow: '0 16px 48px rgba(0,0,0,0.8)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu size={16} color="var(--accent-bright)" />
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {task ? 'Edit FreeRTOS Task' : 'Configure New Dual-Core Task'}
            </span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
              Task Identifier Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Task_Sensors"
              style={{ width: '100%', fontSize: '12px', padding: '6px', borderRadius: '4px', border: '1px solid var(--border-secondary)', backgroundColor: 'var(--bg-main)', color: 'var(--text-primary)' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
              Target Processor Core Affinity
            </label>
            <select
              value={core}
              onChange={(e) => setCore(parseInt(e.target.value, 10) as RTOSCoreId)}
              style={{ width: '100%', fontSize: '12px', padding: '6px', borderRadius: '4px', border: '1px solid var(--border-secondary)', backgroundColor: 'var(--bg-main)', color: 'var(--text-primary)' }}
            >
              <option value={0}>Core 0 (PRO_CPU) - Internet, Cellular 4G, WiFi, Telemetry</option>
              <option value={1}>Core 1 (APP_CPU) - Audio DAC, PWM LEDs, Buttons, Fast Sensors</option>
              <option value={-1}>No Affinity (tskNO_AFFINITY) - Dynamic Core Balancing</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
                Priority (0 - 24)
              </label>
              <input
                type="number"
                min={0}
                max={24}
                value={priority}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setPriority(Number.isFinite(val) ? Math.min(24, Math.max(0, val)) : 0);
                }}
                style={{ width: '100%', fontSize: '12px', padding: '6px', borderRadius: '4px', border: '1px solid var(--border-secondary)', backgroundColor: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
                Stack Memory
              </label>
              <select
                value={stackBytes}
                onChange={(e) => setStackBytes(parseInt(e.target.value, 10))}
                style={{ width: '100%', fontSize: '12px', padding: '6px', borderRadius: '4px', border: '1px solid var(--border-secondary)', backgroundColor: 'var(--bg-main)', color: 'var(--text-primary)' }}
              >
                <option value={2048}>2 KB (Lightweight / LEDs)</option>
                <option value={4096}>4 KB (Recommended Standard)</option>
                <option value={8192}>8 KB (Heavy Audio / TLS)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
                Period (ms)
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                value={periodMs}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setPeriodMs(Number.isFinite(val) ? Math.max(1, val) : 1);
                }}
                style={{ width: '100%', fontSize: '12px', padding: '6px', borderRadius: '4px', border: '1px solid var(--border-secondary)', backgroundColor: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
                Delay Precision
              </label>
              <select
                value={delayType}
                onChange={(e) => setDelayType(e.target.value as RTOSDelayType)}
                style={{ width: '100%', fontSize: '12px', padding: '6px', borderRadius: '4px', border: '1px solid var(--border-secondary)', backgroundColor: 'var(--bg-main)', color: 'var(--text-primary)' }}
              >
                <option value="vTaskDelay">vTaskDelay (Standard)</option>
                <option value="vTaskDelayUntil">vTaskDelayUntil (Jitter-Free)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0' }}>
            <input
              type="checkbox"
              id="wdt-checkbox"
              checked={wdtEnabled}
              onChange={(e) => setWdtEnabled(e.target.checked)}
              style={{ cursor: 'pointer' }}
            />
            <label htmlFor="wdt-checkbox" style={{ fontSize: '11px', color: 'var(--text-primary)', cursor: 'pointer' }}>
              Enable ESP Task Watchdog Timer (WDT) Protection
            </label>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '3px' }}>
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What role does this task play?"
              style={{ width: '100%', fontSize: '12px', padding: '6px', borderRadius: '4px', border: '1px solid var(--border-secondary)', backgroundColor: 'var(--bg-main)', color: 'var(--text-primary)' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {task ? 'Save Changes' : 'Create Task'}
          </Button>
        </div>
      </div>
    </div>
  );
};

const QueueFormModal: React.FC<{
  queue: RTOSQueueItem | null;
  onClose: () => void;
  onSave: (q: Omit<RTOSQueueItem, 'id'>) => void;
}> = ({ queue, onClose, onSave }) => {
  const [name, setName] = useState(queue?.name || 'qSensorData');
  const [itemType, setItemType] = useState(queue?.itemType || 'SensorData_t');
  const [length, setLength] = useState(queue?.length || 16);
  const [sourceCore, setSourceCore] = useState<RTOSCoreId>(queue?.sourceCore ?? 1);
  const [targetCore, setTargetCore] = useState<RTOSCoreId>(queue?.targetCore ?? 0);
  const [description, setDescription] = useState(queue?.description || 'Inter-core sensor data transport');

  const handleSubmit = () => {
    if (!name.trim()) return;
    onSave({
      name: name.trim().replace(/[^a-zA-Z0-9_]/g, ''),
      itemType: itemType.trim(),
      length,
      sourceCore,
      targetCore,
      description,
    });
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '440px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: '8px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {queue ? 'Edit Inter-Core Queue' : 'Create Inter-Core Queue'}
          </span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Queue Handle Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%', fontSize: '12px', padding: '6px' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Payload Struct Type</label>
            <input type="text" value={itemType} onChange={(e) => setItemType(e.target.value)} style={{ width: '100%', fontSize: '12px', padding: '6px' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Sender Core</label>
              <select value={sourceCore} onChange={(e) => setSourceCore(parseInt(e.target.value, 10) as RTOSCoreId)} style={{ width: '100%', fontSize: '12px', padding: '6px' }}>
                <option value={1}>Core 1 (APP_CPU)</option>
                <option value={0}>Core 0 (PRO_CPU)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Receiver Core</label>
              <select value={targetCore} onChange={(e) => setTargetCore(parseInt(e.target.value, 10) as RTOSCoreId)} style={{ width: '100%', fontSize: '12px', padding: '6px' }}>
                <option value={0}>Core 0 (PRO_CPU)</option>
                <option value={1}>Core 1 (APP_CPU)</option>
              </select>
            </div>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Queue Buffer Depth</label>
            <input
              type="number"
              min={1}
              max={256}
              value={length}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                setLength(Number.isFinite(val) ? Math.min(256, Math.max(1, val)) : 1);
              }}
              style={{ width: '100%', fontSize: '12px', padding: '6px' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Description</label>
            <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} style={{ width: '100%', fontSize: '12px', padding: '6px' }} />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>{queue ? 'Save' : 'Create'}</Button>
        </div>
      </div>
    </div>
  );
};

const MutexFormModal: React.FC<{
  mutex: RTOSMutexItem | null;
  onClose: () => void;
  onSave: (m: Omit<RTOSMutexItem, 'id'>) => void;
}> = ({ mutex, onClose, onSave }) => {
  const [name, setName] = useState(mutex?.name || 'mutexHardwareBus');
  const [type, setType] = useState<RTOSMutexType>(mutex?.type || 'mutex');
  const [description, setDescription] = useState(mutex?.description || 'Thread-safe hardware access lock');

  const handleSubmit = () => {
    if (!name.trim()) return;
    onSave({
      name: name.trim().replace(/[^a-zA-Z0-9_]/g, ''),
      type,
      description,
    });
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '420px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: '8px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {mutex ? 'Edit Mutex / Semaphore' : 'Create Mutex / Semaphore'}
          </span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Handle Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%', fontSize: '12px', padding: '6px' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Primitive Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as RTOSMutexType)} style={{ width: '100%', fontSize: '12px', padding: '6px' }}>
              <option value="mutex">Mutex (with Priority Inheritance)</option>
              <option value="recursive_mutex">Recursive Mutex (Re-entrant)</option>
              <option value="binary_semaphore">Binary Semaphore (Signaling)</option>
              <option value="counting_semaphore">Counting Semaphore</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)' }}>Description</label>
            <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} style={{ width: '100%', fontSize: '12px', padding: '6px' }} />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit}>{mutex ? 'Save' : 'Create'}</Button>
        </div>
      </div>
    </div>
  );
};
