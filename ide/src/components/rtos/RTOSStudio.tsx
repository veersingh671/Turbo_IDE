import React, { useState } from 'react';
import {
  Cpu,
  Layers,
  Activity,
  Plus,
  Trash2,
  Check,
  Code2,
  Copy,
  Download,
  Clock,
  ArrowRightLeft,
  ShieldCheck,
  Zap,
  Sliders,
  X,
  FileCode,
  HardDrive,
  CheckCircle2,
  Sparkles,
  Globe,
  Volume2,
  Lightbulb,
  Info,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { Button } from '../common/Button';
import { useRTOSStore } from '../../stores/rtosStore';
import { RTOSTaskItem, RTOSCoreId, RTOSTaskCategory } from '../../types/rtos';
import { notificationService } from '../../services/notificationService';

export const RTOSStudio: React.FC = () => {
  const {
    tasks,
    queues,
    mutexes,
    telemetry,
    taskModalOpen,
    setTaskModalOpen,
    codeExportModalOpen,
    setCodeExportModalOpen,
    editingTask,
    addTask,
    updateTask,
    deleteTask,
    toggleTask,
    moveTaskToCore,
    generateCppCode,
    generateHeaderCode,
  } = useRTOSStore();

  const [mode, setMode] = useState<'simple' | 'advanced'>('simple');
  const [activeTab, setActiveTab] = useState<'scheduler' | 'ipc'>('scheduler');
  const [codeType, setCodeType] = useState<'cpp' | 'header'>('cpp');
  const [explanationOpen, setExplanationOpen] = useState(true);

  const core0Tasks = tasks.filter((t) => t.core === 0);
  const core1Tasks = tasks.filter((t) => t.core === 1);
  const unpinnedTasks = tasks.filter((t) => t.core === -1);

  const copyGeneratedCode = () => {
    const code = codeType === 'cpp' ? generateCppCode() : generateHeaderCode();
    navigator.clipboard.writeText(code);
    notificationService.success(`Copied ${codeType === 'cpp' ? 'rtos_scheduler.cpp' : 'rtos_scheduler.h'} to clipboard!`);
  };

  const copySimpleSnippet = () => {
    const snippet = `// 1. Include the simple FreeRTOS helper
#include "core/easy_rtos.h"

// 2. Define your functions
void myInternetTask() {
    // This runs on Core 0 (e.g. check 4G, send MQTT)
    Serial.println("Core 0 is uploading to cloud...");
}

void myAudioTask() {
    // This runs on Core 1 (e.g. play audio, check buttons)
    Serial.println("Core 1 is playing sound without any lag!");
}

void setup() {
    Serial.begin(115200);

    // 3. Start both cores in 2 simple lines:
    EasyRTOS::runOnCore0("InternetTask", myInternetTask, 50); // every 50ms
    EasyRTOS::runOnCore1("AudioTask",    myAudioTask,    10); // every 10ms
}

void loop() {
    // Both cores run automatically in the background!
}
`;
    navigator.clipboard.writeText(snippet);
    notificationService.success('Copied Simple 2-Line Dual-Core Code to clipboard!');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
      {/* 1. Header & System Overview */}
      <div
        style={{
          padding: '12px',
          borderBottom: '1px solid var(--border-primary)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '6px',
                backgroundColor: 'rgba(168, 85, 247, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#C084FC',
                boxShadow: '0 0 10px rgba(168, 85, 247, 0.25)',
              }}
            >
              <Cpu size={16} />
            </div>
            <div>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', display: 'block' }}>
                DUAL-CORE RTOS STUDIO
              </span>
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                ESP32 2-Core Controller Scheduler
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              onClick={() => setCodeExportModalOpen(true)}
              title="View Generated Code"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                backgroundColor: 'rgba(168, 85, 247, 0.15)',
                border: '1px solid rgba(168, 85, 247, 0.3)',
                borderRadius: '4px',
                color: '#C084FC',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Code2 size={12} />
              <span>Code</span>
            </button>

            <button
              onClick={() => setTaskModalOpen(true, null)}
              title="Add New Task"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                backgroundColor: 'var(--accent-primary)',
                border: 'none',
                borderRadius: '4px',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Plus size={12} />
              <span>+ Task</span>
            </button>
          </div>
        </div>

        {/* Mode Toggle: Simple vs Advanced */}
        <div
          style={{
            display: 'flex',
            backgroundColor: 'var(--bg-main)',
            borderRadius: '6px',
            padding: '3px',
            border: '1px solid var(--border-secondary)',
          }}
        >
          <button
            onClick={() => setMode('simple')}
            style={{
              flex: 1,
              padding: '5px 8px',
              border: 'none',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              backgroundColor: mode === 'simple' ? 'var(--accent-primary)' : 'transparent',
              color: mode === 'simple' ? '#ffffff' : 'var(--text-secondary)',
              transition: 'all 150ms ease',
            }}
          >
            <Sparkles size={12} />
            Simple Mode (Easy)
          </button>
          <button
            onClick={() => setMode('advanced')}
            style={{
              flex: 1,
              padding: '5px 8px',
              border: 'none',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              backgroundColor: mode === 'advanced' ? 'var(--accent-primary)' : 'transparent',
              color: mode === 'advanced' ? '#ffffff' : 'var(--text-secondary)',
              transition: 'all 150ms ease',
            }}
          >
            <Sliders size={12} />
            Advanced FreeRTOS
          </button>
        </div>

        {/* Real-time Dual-Core Load & Heap Telemetry */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '6px',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-secondary)',
            borderRadius: '6px',
            padding: '8px',
          }}
        >
          {/* Core 0 Telemetry */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
              <span style={{ fontWeight: 600, color: '#60A5FA' }}>Core 0 (Internet)</span>
              <span style={{ color: 'var(--text-secondary)' }}>{telemetry.core0CpuPercent}% load</span>
            </div>
            <div
              style={{
                height: '4px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                borderRadius: '2px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${telemetry.core0CpuPercent}%`,
                  backgroundColor: '#60A5FA',
                  borderRadius: '2px',
                }}
              />
            </div>
            <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
              {core0Tasks.filter((t) => t.enabled).length} active tasks
            </span>
          </div>

          {/* Core 1 Telemetry */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
              <span style={{ fontWeight: 600, color: '#34D399' }}>Core 1 (Hardware)</span>
              <span style={{ color: 'var(--text-secondary)' }}>{telemetry.core1CpuPercent}% load</span>
            </div>
            <div
              style={{
                height: '4px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                borderRadius: '2px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${telemetry.core1CpuPercent}%`,
                  backgroundColor: '#34D399',
                  borderRadius: '2px',
                }}
              />
            </div>
            <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
              {core1Tasks.filter((t) => t.enabled).length} active tasks
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* SIMPLE MODE: Visual, Plain-English, Easy-to-understand */}
      {/* ========================================================= */}
      {mode === 'simple' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px' }}>
          {/* Simple Explanation Banner */}
          <div
            style={{
              backgroundColor: 'rgba(88, 166, 255, 0.08)',
              border: '1px solid rgba(88, 166, 255, 0.25)',
              borderRadius: '6px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
              }}
              onClick={() => setExplanationOpen(!explanationOpen)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Info size={14} color="var(--accent-primary)" />
                <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  How Dual-Core Works (Simple 2-Worker Rule)
                </span>
              </div>
              {explanationOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </div>

            {explanationOpen && (
              <p style={{ fontSize: '11px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                Think of your controller as having <strong>2 independent workers</strong> running simultaneously:
                <br />
                • <strong>Core 0 (The Internet Worker):</strong> Does slow work like talking to 4G LTE or WiFi.
                <br />
                • <strong>Core 1 (The Real-Time Worker):</strong> Does instant work like playing music, lighting LEDs, and buttons.
                <br />
                <em>Result: Even if 4G network takes 5 seconds to connect, your music & buttons will NEVER lag or freeze!</em>
              </p>
            )}
          </div>

          {/* Core 0 Box: Internet & Background */}
          <div
            style={{
              backgroundColor: 'var(--bg-main)',
              border: '1px solid rgba(96, 165, 250, 0.3)',
              borderRadius: '6px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Globe size={14} color="#60A5FA" />
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#60A5FA' }}>
                  CORE 0: Internet & Background Worker
                </span>
              </div>
              <button
                onClick={() => setTaskModalOpen(true, null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '10px',
                  color: 'var(--accent-primary)',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                + Add Task
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {core0Tasks.map((t) => (
                <div
                  key={t.id}
                  style={{
                    backgroundColor: 'var(--bg-sidebar)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: '4px',
                    padding: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        backgroundColor: t.enabled ? '#60A5FA' : 'var(--text-muted)',
                      }}
                    />
                    <div>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>
                        {t.name}
                      </span>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        Runs automatically every {t.periodMs} ms
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={t.enabled}
                    onChange={() => toggleTask(t.id)}
                    title={t.enabled ? 'Pause' : 'Resume'}
                    style={{ cursor: 'pointer' }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Core 1 Box: Real-Time Hardware */}
          <div
            style={{
              backgroundColor: 'var(--bg-main)',
              border: '1px solid rgba(52, 211, 153, 0.3)',
              borderRadius: '6px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Volume2 size={14} color="#34D399" />
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#34D399' }}>
                  CORE 1: Audio, LEDs & Hardware Worker
                </span>
              </div>
              <button
                onClick={() => setTaskModalOpen(true, null)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '10px',
                  color: 'var(--accent-primary)',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                + Add Task
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {core1Tasks.map((t) => (
                <div
                  key={t.id}
                  style={{
                    backgroundColor: 'var(--bg-sidebar)',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: '4px',
                    padding: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        backgroundColor: t.enabled ? '#34D399' : 'var(--text-muted)',
                      }}
                    />
                    <div>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-primary)', display: 'block' }}>
                        {t.name}
                      </span>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        Runs automatically every {t.periodMs} ms
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={t.enabled}
                    onChange={() => toggleTask(t.id)}
                    title={t.enabled ? 'Pause' : 'Resume'}
                    style={{ cursor: 'pointer' }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Simple 2-Line Code Snippet Generator Card */}
          <div
            style={{
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: '6px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                SIMPLE DUAL-CORE CODE (2 Lines to Use)
              </span>
              <button
                onClick={copySimpleSnippet}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '3px 6px',
                  backgroundColor: 'var(--bg-hover)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: '3px',
                  color: 'var(--text-primary)',
                  fontSize: '10px',
                  cursor: 'pointer',
                }}
              >
                <Copy size={11} />
                <span>Copy 2-Line Code</span>
              </button>
            </div>

            <pre
              style={{
                backgroundColor: 'var(--bg-sidebar)',
                border: '1px solid var(--border-primary)',
                borderRadius: '4px',
                padding: '8px',
                fontSize: '10px',
                fontFamily: 'Consolas, monospace',
                color: '#9CDCFE',
                margin: 0,
                overflowX: 'auto',
                lineHeight: 1.4,
              }}
            >
{`// Run function on Core 0 (every 100ms):
EasyRTOS::runOnCore0("Internet", myInternetCode, 100);

// Run function on Core 1 (every 20ms):
EasyRTOS::runOnCore1("Audio",    myAudioCode,    20);`}
            </pre>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ADVANCED MODE: Full FreeRTOS Priorities, Queues, Mutexes */}
      {/* ========================================================= */}
      {mode === 'advanced' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '12px' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              onClick={() => setActiveTab('scheduler')}
              style={{
                flex: 1,
                padding: '4px',
                fontSize: '11px',
                fontWeight: activeTab === 'scheduler' ? 600 : 400,
                backgroundColor: activeTab === 'scheduler' ? 'var(--bg-hover)' : 'transparent',
                color: activeTab === 'scheduler' ? 'var(--text-primary)' : 'var(--text-muted)',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Task Priorities & Affinity
            </button>
            <button
              onClick={() => setActiveTab('ipc')}
              style={{
                flex: 1,
                padding: '4px',
                fontSize: '11px',
                fontWeight: activeTab === 'ipc' ? 600 : 400,
                backgroundColor: activeTab === 'ipc' ? 'var(--bg-hover)' : 'transparent',
                color: activeTab === 'ipc' ? 'var(--text-primary)' : 'var(--text-muted)',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Queues & Mutexes ({queues.length + mutexes.length})
            </button>
          </div>

          {activeTab === 'scheduler' && (
            <>
              {/* CORE 0 ADVANCED */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#60A5FA' }}>
                  CORE 0: PRO_CPU (Protocol CPU)
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {core0Tasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onToggle={() => toggleTask(task.id)}
                      onDelete={() => deleteTask(task.id)}
                      onEdit={() => setTaskModalOpen(true, task)}
                      onMoveCore={(c) => moveTaskToCore(task.id, c)}
                    />
                  ))}
                </div>
              </div>

              {/* CORE 1 ADVANCED */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#34D399' }}>
                  CORE 1: APP_CPU (Application CPU)
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {core1Tasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onToggle={() => toggleTask(task.id)}
                      onDelete={() => deleteTask(task.id)}
                      onEdit={() => setTaskModalOpen(true, task)}
                      onMoveCore={(c) => moveTaskToCore(task.id, c)}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'ipc' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  INTER-CORE QUEUES
                </span>
                {queues.map((q) => (
                  <div
                    key={q.id}
                    style={{
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-secondary)',
                      borderRadius: '6px',
                      padding: '8px 10px',
                      marginBottom: '6px',
                    }}
                  >
                    <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 600, color: 'var(--accent-primary)' }}>
                      {q.name}
                    </span>
                    <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>
                      {q.description}
                    </p>
                  </div>
                ))}
              </div>

              <div>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  INTER-CORE MUTEXES
                </span>
                {mutexes.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-secondary)',
                      borderRadius: '6px',
                      padding: '8px 10px',
                      marginBottom: '6px',
                    }}
                  >
                    <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 600, color: '#34D399' }}>
                      {m.name}
                    </span>
                    <p style={{ fontSize: '10px', color: 'var(--text-muted)', margin: 0 }}>
                      {m.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Task Creation & Edit Modal */}
      {taskModalOpen && (
        <TaskFormModal
          task={editingTask}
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

      {/* C++ Code Export Modal */}
      {codeExportModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
          onClick={() => setCodeExportModalOpen(false)}
        >
          <div
            style={{
              width: '680px',
              maxHeight: '85vh',
              backgroundColor: 'var(--bg-sidebar)',
              border: '1px solid var(--border-primary)',
              borderRadius: '8px',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              boxShadow: '0 12px 40px rgba(0,0,0,0.8)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Code2 size={18} color="#C084FC" />
                <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Generated FreeRTOS Dual-Core Firmware Code
                </span>
              </div>
              <button
                onClick={() => setCodeExportModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                onClick={() => setCodeType('cpp')}
                style={{
                  padding: '5px 10px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: codeType === 'cpp' ? 'var(--accent-primary)' : 'var(--bg-main)',
                  color: codeType === 'cpp' ? '#fff' : 'var(--text-secondary)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                rtos_scheduler.cpp (Implementation)
              </button>
              <button
                onClick={() => setCodeType('header')}
                style={{
                  padding: '5px 10px',
                  fontSize: '11px',
                  fontWeight: 600,
                  backgroundColor: codeType === 'header' ? 'var(--accent-primary)' : 'var(--bg-main)',
                  color: codeType === 'header' ? '#fff' : 'var(--text-secondary)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                rtos_scheduler.h (Headers & IPC)
              </button>
            </div>

            <textarea
              readOnly
              value={codeType === 'cpp' ? generateCppCode() : generateHeaderCode()}
              rows={18}
              style={{
                width: '100%',
                backgroundColor: 'var(--bg-main)',
                border: '1px solid var(--border-primary)',
                borderRadius: '6px',
                padding: '10px',
                fontFamily: 'Consolas, monospace',
                fontSize: '11px',
                color: '#9CDCFE',
                resize: 'none',
                outline: 'none',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="secondary" onClick={() => setCodeExportModalOpen(false)}>
                Close
              </Button>
              <Button variant="primary" icon={<Copy size={13} />} onClick={copyGeneratedCode}>
                Copy Code to Clipboard
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Sub-component: Task Card
const TaskCard: React.FC<{
  task: RTOSTaskItem;
  onToggle: () => void;
  onDelete: () => void;
  onEdit: () => void;
  onMoveCore: (c: RTOSCoreId) => void;
}> = ({ task, onToggle, onDelete, onEdit, onMoveCore }) => {
  return (
    <div
      style={{
        backgroundColor: 'var(--bg-main)',
        border: '1px solid var(--border-secondary)',
        borderRadius: '6px',
        padding: '8px 10px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        opacity: task.enabled ? 1 : 0.6,
        transition: 'all 150ms ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
          <div
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: task.enabled ? (task.core === 0 ? '#60A5FA' : '#34D399') : 'var(--text-muted)',
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontFamily: 'monospace',
              fontSize: '11px',
              fontWeight: 700,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {task.name}
          </span>
          <span
            style={{
              fontSize: '9px',
              fontWeight: 700,
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              padding: '1px 4px',
              borderRadius: '3px',
              color: 'var(--text-secondary)',
            }}
          >
            P{task.priority}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {/* Core Switch Pill */}
          <button
            onClick={() => onMoveCore(task.core === 0 ? 1 : 0)}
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
            → Core {task.core === 0 ? '1' : '0'}
          </button>

          {/* Toggle */}
          <input
            type="checkbox"
            checked={task.enabled}
            onChange={onToggle}
            title={task.enabled ? 'Pause task' : 'Enable task'}
            style={{ cursor: 'pointer' }}
          />

          {/* Delete */}
          <button
            onClick={onDelete}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '2px',
              display: 'flex',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--error)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '10px', color: 'var(--text-muted)' }}>
        <span>Stack: {task.stackDepthBytes} B</span>
        <span>•</span>
        <span>Period: {task.periodMs} ms</span>
        <span>•</span>
        <span>Load: {task.cpuLoadPercent}%</span>
      </div>

      <p style={{ fontSize: '10px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.3 }}>
        {task.description}
      </p>
    </div>
  );
};

// Modal for Creating / Editing Task
const TaskFormModal: React.FC<{
  task: RTOSTaskItem | null;
  onClose: () => void;
  onSave: (task: Omit<RTOSTaskItem, 'id' | 'cpuLoadPercent' | 'state'>) => void;
}> = ({ task, onClose, onSave }) => {
  const [name, setName] = useState(task?.name || 'Task_SensorSampler');
  const [core, setCore] = useState<RTOSCoreId>(task?.core ?? 1);
  const [priority, setPriority] = useState(task?.priority || 3);
  const [stackBytes, setStackBytes] = useState(task?.stackDepthBytes || 4096);
  const [periodMs, setPeriodMs] = useState(task?.periodMs || 20);
  const [description, setDescription] = useState(task?.description || 'Periodic dual-core sensor loop task');
  const [category, setCategory] = useState<RTOSTaskCategory>(task?.category || 'sensor');

  const handleSubmit = () => {
    if (!name.trim()) {
      notificationService.warning('Task name is required');
      return;
    }
    const cleanName = name.trim().replace(/[^a-zA-Z0-9_]/g, '');
    onSave({
      name: cleanName,
      functionName: `v${cleanName}`,
      core,
      priority,
      stackDepthBytes: stackBytes,
      periodMs,
      category,
      description,
      enabled: true,
      useQueue: false,
      useMutex: false,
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
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '460px',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: '8px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          boxShadow: '0 12px 36px rgba(0,0,0,0.8)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu size={16} color="#C084FC" />
            <span style={{ fontSize: '14px', fontWeight: 600 }}>
              {task ? 'Edit FreeRTOS Task' : 'Configure New Dual-Core Task'}
            </span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              Task Identifier Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Task_Sensors"
              style={{ width: '100%', fontSize: '12px' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              Which Core Should Do the Work?
            </label>
            <select
              value={core}
              onChange={(e) => setCore(parseInt(e.target.value, 10) as RTOSCoreId)}
              style={{ width: '100%', fontSize: '12px' }}
            >
              <option value={0}>Core 0 (Internet & Cloud) - Modem, 4G, WiFi, Background</option>
              <option value={1}>Core 1 (Hardware & Audio) - Real-time Audio, LEDs, Buttons</option>
              <option value={-1}>No Affinity (Any Available Core)</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Priority (0 - 24)
              </label>
              <input
                type="number"
                min={0}
                max={24}
                value={priority}
                onChange={(e) => setPriority(parseInt(e.target.value, 10))}
                style={{ width: '100%', fontSize: '12px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Memory Size
              </label>
              <select
                value={stackBytes}
                onChange={(e) => setStackBytes(parseInt(e.target.value, 10))}
                style={{ width: '100%', fontSize: '12px' }}
              >
                <option value={2048}>2 KB (Lightweight)</option>
                <option value={4096}>4 KB (Recommended)</option>
                <option value={8192}>8 KB (Heavy / Audio)</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              How Often to Run?
            </label>
            <select
              value={periodMs}
              onChange={(e) => setPeriodMs(parseInt(e.target.value, 10))}
              style={{ width: '100%', fontSize: '12px' }}
            >
              <option value={5}>Every 5 ms (Super Fast - 200 times/sec)</option>
              <option value={20}>Every 20 ms (Fast - 50 times/sec)</option>
              <option value={50}>Every 50 ms (Normal - 20 times/sec)</option>
              <option value={100}>Every 100 ms (10 times/sec)</option>
              <option value={1000}>Every 1000 ms (Once per second)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this task do?"
              style={{ width: '100%', fontSize: '12px' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {task ? 'Save Changes' : 'Start Task'}
          </Button>
        </div>
      </div>
    </div>
  );
};
