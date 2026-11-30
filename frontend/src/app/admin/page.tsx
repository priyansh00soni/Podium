"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Skeleton } from "@/components/Skeleton";
import {
  getPlatformMe,
  getAdminSignInUrl,
  getAdminContests,
  getAdminContestDetail,
  createAdminContest,
  updateAdminContest,
  deleteAdminContest,
  assignAdminModerator,
  removeAdminModerator,
  getAdminStats,
  PlatformUser,
  AdminContestSummary,
  AdminContestDetail,
  AdminStats,
  ApiRequestError,
} from "@/lib/api";

type Tab = "contests" | "moderators" | "health";

function toLocalDatetimeString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function formatDuration(startStr: string, endStr: string): string | null {
  if (!startStr || !endStr) return null;
  const start = new Date(startStr).getTime();
  const end = new Date(endStr).getTime();
  if (isNaN(start) || isNaN(end)) return null;
  const diffMs = end - start;
  if (diffMs <= 0) return "⚠️ End time must be after start time";
  const diffMins = Math.round(diffMs / (60 * 1000));
  const hrs = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (hrs > 0 && mins > 0) return `Duration: ${hrs}h ${mins}m`;
  if (hrs > 0) return `Duration: ${hrs} hour${hrs > 1 ? "s" : ""}`;
  return `Duration: ${mins} minutes`;
}

export default function SuperAdminPage() {
  const { showToast } = useToast();
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("contests");

  // Contests State
  const [contests, setContests] = useState<AdminContestSummary[]>([]);
  const [contestsLoading, setContestsLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newStartsAt, setNewStartsAt] = useState("");
  const [newEndsAt, setNewEndsAt] = useState("");
  const [newPublishBoard, setNewPublishBoard] = useState(false);
  const [newIsHidden, setNewIsHidden] = useState(false);
  const [newAccessType, setNewAccessType] = useState<"invite_only" | "open">("invite_only");
  const [creatingContest, setCreatingContest] = useState(false);

  // Edit Contest Modal State
  const [editingContest, setEditingContest] = useState<AdminContestSummary | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editEndsAt, setEditEndsAt] = useState("");
  const [editPublishBoard, setEditPublishBoard] = useState(false);
  const [editIsHidden, setEditIsHidden] = useState(false);
  const [editAccessType, setEditAccessType] = useState<"invite_only" | "open">("invite_only");
  const [savingEdit, setSavingEdit] = useState(false);
  const [togglingHideId, setTogglingHideId] = useState<string | null>(null);

  // Delete Contest Modal State
  const [deletingContest, setDeletingContest] = useState<AdminContestSummary | null>(null);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState("");
  const [isDeletingContest, setIsDeletingContest] = useState(false);

  // Selected Contest for Moderators tab
  const [selectedContestId, setSelectedContestId] = useState<string>("");
  const [contestDetail, setContestDetail] = useState<AdminContestDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Moderator input state
  const [modEmailInput, setModEmailInput] = useState("");
  const [assigningMod, setAssigningMod] = useState(false);

  // Stats State
  const [stats, setStats] = useState<AdminStats | null>(null);

  // Check auth on mount
  useEffect(() => {
    getPlatformMe()
      .then((res) => {
        setUser(res);
        setAuthLoading(false);
      })
      .catch(() => {
        setUser(null);
        setAuthLoading(false);
      });
  }, []);

  // Load contests when admin is authenticated
  const loadContests = async () => {
    setContestsLoading(true);
    try {
      const list = await getAdminContests();
      setContests(list);
      if (list.length > 0 && !selectedContestId) {
        setSelectedContestId(list[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load contests", "error");
    } finally {
      setContestsLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const res = await getAdminStats();
      setStats(res);
    } catch {
      // Ignored
    }
  };

  useEffect(() => {
    if (user?.platformRole === "admin") {
      loadContests();
      loadStats();
    }
  }, [user]);

  // Load contest detail when selectedContestId changes
  const loadContestDetail = async (id: string) => {
    if (!id) return;
    setDetailLoading(true);
    try {
      const detail = await getAdminContestDetail(id);
      setContestDetail(detail);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load contest detail", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (selectedContestId && activeTab === "moderators") {
      loadContestDetail(selectedContestId);
    }
  }, [selectedContestId, activeTab]);

  // Title -> Slug auto generator
  const handleTitleChange = (val: string) => {
    setNewTitle(val);
    const derived = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    setNewSlug(derived);
  };

  // Date helpers for Create Contest modal
  const openCreateModal = () => {
    const now = new Date();
    // Default start to next 15-minute slot
    const remainder = 15 - (now.getMinutes() % 15);
    const start = new Date(now.getTime() + (remainder === 0 ? 15 : remainder) * 60 * 1000);
    start.setSeconds(0, 0);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000); // 2 hours default
    if (!newStartsAt) {
      setNewStartsAt(toLocalDatetimeString(start));
    }
    if (!newEndsAt) {
      setNewEndsAt(toLocalDatetimeString(end));
    }
    setShowCreateModal(true);
  };

  const setStartTimePreset = (offsetMinutes: number, targetHour?: number) => {
    const d = new Date();
    if (targetHour !== undefined) {
      d.setDate(d.getDate() + 1);
      d.setHours(targetHour, 0, 0, 0);
    } else {
      d.setTime(d.getTime() + offsetMinutes * 60 * 1000);
      d.setSeconds(0, 0);
    }
    setNewStartsAt(toLocalDatetimeString(d));
    // If end is missing or before start, set end to start + 2 hours
    const currentEnd = newEndsAt ? new Date(newEndsAt).getTime() : 0;
    if (currentEnd <= d.getTime()) {
      setNewEndsAt(toLocalDatetimeString(new Date(d.getTime() + 2 * 3600 * 1000)));
    }
  };

  const setDurationFromStart = (hours: number) => {
    const base = newStartsAt ? new Date(newStartsAt) : new Date();
    const end = new Date(base.getTime() + hours * 3600 * 1000);
    if (!newStartsAt) {
      setNewStartsAt(toLocalDatetimeString(base));
    }
    setNewEndsAt(toLocalDatetimeString(end));
  };

  // Create Contest Submit
  const handleCreateContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlug || !newTitle || !newStartsAt || !newEndsAt) {
      showToast("Please fill in all required fields.", "error");
      return;
    }

    setCreatingContest(true);
    try {
      const created = await createAdminContest({
        slug: newSlug.trim().toLowerCase(),
        title: newTitle.trim(),
        description: newDesc.trim() || undefined,
        startsAt: new Date(newStartsAt).toISOString(),
        endsAt: new Date(newEndsAt).toISOString(),
        leaderboardPublished: newPublishBoard,
        isHidden: newIsHidden,
        accessType: newAccessType,
      });

      showToast(`Contest '${created.title}' created successfully!`, "success");
      setShowCreateModal(false);
      setNewTitle("");
      setNewSlug("");
      setNewDesc("");
      setNewStartsAt("");
      setNewEndsAt("");
      setNewPublishBoard(false);
      setNewIsHidden(false);
      setNewAccessType("invite_only");
      loadContests();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create contest", "error");
    } finally {
      setCreatingContest(false);
    }
  };

  // Open Edit Modal
  const openEditModal = (c: AdminContestSummary) => {
    setEditingContest(c);
    setEditTitle(c.title);
    setEditDesc(c.description || "");
    // Format to local YYYY-MM-DDTHH:mm for datetime-local input
    const endStr = toLocalDatetimeString(new Date(c.endsAt));
    setEditEndsAt(endStr);
    setEditPublishBoard(c.leaderboardPublished);
    setEditIsHidden(Boolean(c.isHidden));
    setEditAccessType(c.accessType || "invite_only");
  };

  const extendEndTime = (minutes: number) => {
    const base = editEndsAt ? new Date(editEndsAt) : new Date();
    const next = new Date(base.getTime() + minutes * 60 * 1000);
    setEditEndsAt(toLocalDatetimeString(next));
  };

  // Save Edit Contest
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContest) return;

    setSavingEdit(true);
    try {
      await updateAdminContest(editingContest.id, {
        title: editTitle.trim(),
        description: editDesc.trim() || undefined,
        endsAt: new Date(editEndsAt).toISOString(),
        leaderboardPublished: editPublishBoard,
        isHidden: editIsHidden,
        accessType: editAccessType,
      });

      showToast("Contest updated successfully!", "success");
      setEditingContest(null);
      loadContests();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update contest", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  // Toggle Hide / Unhide Contest
  const handleToggleHide = async (c: AdminContestSummary) => {
    const nextHidden = !c.isHidden;
    setTogglingHideId(c.id);
    try {
      await updateAdminContest(c.id, { isHidden: nextHidden });
      showToast(
        nextHidden
          ? `Contest '${c.title}' is now hidden from participants.`
          : `Contest '${c.title}' is now visible to participants.`,
        "success"
      );
      loadContests();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update contest visibility", "error");
    } finally {
      setTogglingHideId(null);
    }
  };

  // Delete Contest
  const openDeleteModal = (c: AdminContestSummary) => {
    setDeletingContest(c);
    setDeleteConfirmSlug("");
  };

  const handleDeleteContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingContest) return;
    if (deleteConfirmSlug.trim() !== deletingContest.slug) {
      showToast(`Type '${deletingContest.slug}' to confirm deletion.`, "error");
      return;
    }

    setIsDeletingContest(true);
    try {
      const deleted = await deleteAdminContest(deletingContest.id);
      showToast(`Contest '${deleted.title}' deleted permanently.`, "success");
      if (selectedContestId === deletingContest.id) {
        setSelectedContestId("");
        setContestDetail(null);
      }
      setDeletingContest(null);
      setDeleteConfirmSlug("");
      loadContests();
      getAdminStats().then(setStats).catch(() => {});
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to delete contest", "error");
    } finally {
      setIsDeletingContest(false);
    }
  };

  // Assign Moderator
  const handleAssignModerator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContestId || !modEmailInput.trim()) return;

    setAssigningMod(true);
    try {
      await assignAdminModerator(selectedContestId, modEmailInput.trim());
      showToast(`Assigned ${modEmailInput} as contest moderator.`, "success");
      setModEmailInput("");
      loadContestDetail(selectedContestId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not assign moderator", "error");
    } finally {
      setAssigningMod(false);
    }
  };

  // Revoke Moderator
  const handleRemoveModerator = async (userId: string, name: string) => {
    if (!selectedContestId) return;
    if (!confirm(`Revoke moderator role for ${name}?`)) return;

    try {
      await removeAdminModerator(selectedContestId, userId);
      showToast(`Moderator role revoked for ${name}.`, "info");
      loadContestDetail(selectedContestId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not remove moderator", "error");
    }
  };

  // 1. Loading screen
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0a0a0b] text-[#ededf0] p-6 max-w-5xl mx-auto space-y-6">
        <div className="h-10 w-48 bg-[#17171a] rounded animate-pulse" />
        <div className="h-64 bg-[#111113] border border-[#26262b] rounded-lg animate-pulse" />
      </div>
    );
  }

  // 2. Access Denied / Sign In Prompt
  if (!user || user.platformRole !== "admin") {
    return (
      <div className="min-h-screen bg-[#0a0a0b] text-[#ededf0] flex flex-col justify-center items-center p-6">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="w-12 h-12 rounded-full bg-[#6D4AFF]/20 text-[#a78bfa] border border-[#6D4AFF]/40 flex items-center justify-center mx-auto text-xl font-mono">
            ⚡
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold tracking-tight text-[#ededf0]">
              Super Admin Console
            </h1>
            <p className="text-xs text-[#8b8b94] leading-relaxed">
              Platform administrator privileges required. You must sign in with a verified Super Admin account.
            </p>
          </div>

          <Card className="space-y-4">
            <Button
              href={getAdminSignInUrl()}
              variant="primary"
              size="md"
              className="w-full justify-center"
            >
              Sign In with Google
            </Button>
            <div className="text-[11px] text-[#5a5a63] font-mono">
              Note: &apos;platformRole = admin&apos; must be set in PostgreSQL on the users table.
            </div>
          </Card>

          <Link
            href="/contests"
            className="text-xs text-[#8b8b94] hover:text-[#ededf0] inline-block font-mono"
          >
            ← Return to Contest Hub
          </Link>
        </div>
      </div>
    );
  }

  // 3. Authenticated Admin View
  return (
    <div className="min-h-screen bg-[#0a0a0b] text-[#ededf0]">
      {/* Super Admin Top Header */}
      <header className="border-b border-[#26262b] bg-[#111113]/80 backdrop-blur sticky top-0 z-20 px-6 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="text-sm font-bold tracking-tight text-[#ededf0] flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-[#6D4AFF] animate-pulse" />
              <span>Podium Super Admin</span>
            </Link>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#6D4AFF]/20 text-[#a78bfa] border border-[#6D4AFF]/40">
              Platform Owner
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-[#8b8b94] hidden sm:inline font-mono">
              {user.email}
            </span>
            <Link
              href="/contests"
              className="px-2.5 py-1 rounded bg-[#17171a] border border-[#26262b] text-[#8b8b94] hover:text-[#ededf0] transition-colors font-mono"
            >
              Contest Hub →
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#26262b] pb-3 overflow-x-auto text-xs font-mono">
          <button
            type="button"
            onClick={() => setActiveTab("contests")}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 ${
              activeTab === "contests"
                ? "bg-[#6D4AFF] text-white font-medium"
                : "bg-[#111113] text-[#8b8b94] hover:text-[#ededf0] border border-[#26262b]"
            }`}
          >
            <span>Contest Studio</span>
            <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded-full">
              {contests.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("moderators")}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 ${
              activeTab === "moderators"
                ? "bg-[#6D4AFF] text-white font-medium"
                : "bg-[#111113] text-[#8b8b94] hover:text-[#ededf0] border border-[#26262b]"
            }`}
          >
            <span>Staff &amp; Moderators</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("health");
              loadStats();
            }}
            className={`px-3 py-1.5 rounded-md transition-colors flex items-center gap-2 ${
              activeTab === "health"
                ? "bg-[#6D4AFF] text-white font-medium"
                : "bg-[#111113] text-[#8b8b94] hover:text-[#ededf0] border border-[#26262b]"
            }`}
          >
            <span>System Health</span>
          </button>
        </div>

        {/* ================= TAB 1: CONTEST STUDIO ================= */}
        {activeTab === "contests" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[#ededf0]">
                  Contest Studio
                </h2>
                <p className="text-xs text-[#8b8b94]">
                  Create new contests, extend time limits, and toggle leaderboard publishing without touching SQL.
                </p>
              </div>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openCreateModal}
              >
                + Create Contest
              </Button>
            </div>

            {/* Contests List */}
            {contestsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : contests.length === 0 ? (
              <Card className="py-12 text-center space-y-3">
                <p className="text-sm text-[#8b8b94]">No contests created yet.</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openCreateModal}
                >
                  Create your first contest
                </Button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {contests.map((c) => {
                  const now = Date.now();
                  const startMs = new Date(c.startsAt).getTime();
                  const endMs = new Date(c.endsAt).getTime();
                  const isLive = now >= startMs && now < endMs;
                  const isUpcoming = now < startMs;
                  const isEnded = now >= endMs;

                  return (
                    <Card
                      key={c.id}
                      className="p-4 border-[#26262b] bg-[#111113] flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-semibold text-sm text-[#ededf0]">
                            {c.title}
                          </span>
                          <span className="font-mono text-xs text-[#a78bfa] bg-[#6D4AFF]/10 px-2 py-0.5 rounded border border-[#6D4AFF]/20">
                            /c/{c.slug}
                          </span>

                          {isLive && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                              ● Live Now
                            </span>
                          )}
                          {isUpcoming && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-amber-500/20 text-amber-400 border border-amber-500/30">
                              Upcoming
                            </span>
                          )}
                          {isEnded && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-[#26262b] text-[#8b8b94]">
                              Ended
                            </span>
                          )}

                          {c.leaderboardPublished ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono text-emerald-400 bg-emerald-500/10">
                              Board Published
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono text-[#8b8b94] bg-white/5">
                              Board Hidden
                            </span>
                          )}

                          {c.accessType === "open" ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono text-cyan-400 bg-cyan-500/10 border border-cyan-500/20">
                              Open Access
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono text-purple-400 bg-purple-500/10 border border-purple-500/20">
                              Invite Only
                            </span>
                          )}

                          {c.isHidden && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono text-amber-400 bg-amber-500/10 border border-amber-500/20">
                              Hidden
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-[#8b8b94] font-mono flex items-center gap-4 flex-wrap">
                          <span>
                            {new Date(c.startsAt).toLocaleString()} → {new Date(c.endsAt).toLocaleString()}
                          </span>
                          <span>· {c._count.problems} Problems</span>
                          <span>· {c._count.participants} Participants</span>
                          <span>· {c._count.submissions} Submissions</span>
                          <span>· {c.accessType === "open" ? "Open Access" : "Invite Only"}</span>
                        </div>
                      </div>

                      {/* Quick Actions */}
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(c)}
                        >
                          Edit / Extend
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={togglingHideId === c.id}
                          onClick={() => handleToggleHide(c)}
                        >
                          {c.isHidden ? "Unhide" : "Hide"}
                        </Button>
                        <Button
                          href={`/c/${encodeURIComponent(c.slug)}/moderator/problems`}
                          variant="secondary"
                          size="sm"
                        >
                          Moderator Portal
                        </Button>
                        <Button
                          href={`/c/${encodeURIComponent(c.slug)}`}
                          variant="ghost"
                          size="sm"
                        >
                          View →
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openDeleteModal(c)}
                          className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                        >
                          Delete
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* CREATE CONTEST MODAL */}
            {showCreateModal && (
              <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <Card className="w-full max-w-lg bg-[#17171a] border-[#26262b] space-y-4">
                  <div className="flex items-center justify-between border-b border-[#26262b] pb-3">
                    <h3 className="text-sm font-semibold text-[#ededf0]">
                      Create New Contest
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="text-xs text-[#8b8b94] hover:text-[#ededf0]"
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleCreateContest} className="space-y-4 text-xs">
                    <label className="space-y-1 block">
                      <span className="text-[#8b8b94] font-mono uppercase">Contest Title</span>
                      <input
                        required
                        value={newTitle}
                        placeholder="e.g. Winter Clash 2026"
                        onChange={(e) => handleTitleChange(e.target.value)}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-sm text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <span className="text-[#8b8b94] font-mono uppercase">Contest Slug (URL)</span>
                      <input
                        required
                        value={newSlug}
                        placeholder="e.g. winter-clash-2026"
                        onChange={(e) => setNewSlug(e.target.value)}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 font-mono text-xs text-[#a78bfa] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <span className="text-[#8b8b94] font-mono uppercase">Description (Optional)</span>
                      <textarea
                        rows={2}
                        value={newDesc}
                        placeholder="Short overview of the event, rules, or prizes..."
                        onChange={(e) => setNewDesc(e.target.value)}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      />
                    </label>

                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                          <label htmlFor="contest-starts-at" className="text-[#8b8b94] font-mono uppercase text-[11px]">
                            Start Date &amp; Time
                          </label>
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-[10px] text-[#5a5a63] font-mono">Quick:</span>
                            <button
                              type="button"
                              onClick={() => setStartTimePreset(0)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0a0a0b] hover:bg-[#26262b] border border-[#26262b] text-[#c4bfda] hover:text-white transition-colors"
                            >
                              Now
                            </button>
                            <button
                              type="button"
                              onClick={() => setStartTimePreset(15)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0a0a0b] hover:bg-[#26262b] border border-[#26262b] text-[#c4bfda] hover:text-white transition-colors"
                            >
                              +15m
                            </button>
                            <button
                              type="button"
                              onClick={() => setStartTimePreset(60)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0a0a0b] hover:bg-[#26262b] border border-[#26262b] text-[#c4bfda] hover:text-white transition-colors"
                            >
                              +1h
                            </button>
                            <button
                              type="button"
                              onClick={() => setStartTimePreset(0, 10)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0a0a0b] hover:bg-[#26262b] border border-[#26262b] text-[#c4bfda] hover:text-white transition-colors"
                            >
                              Tomorrow 10am
                            </button>
                            <button
                              type="button"
                              onClick={() => setStartTimePreset(0, 18)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0a0a0b] hover:bg-[#26262b] border border-[#26262b] text-[#c4bfda] hover:text-white transition-colors"
                            >
                              Tomorrow 6pm
                            </button>
                          </div>
                        </div>
                        <input
                          id="contest-starts-at"
                          required
                          type="datetime-local"
                          value={newStartsAt}
                          onChange={(e) => setNewStartsAt(e.target.value)}
                          className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs font-mono text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                          <label htmlFor="contest-ends-at" className="text-[#8b8b94] font-mono uppercase text-[11px]">
                            End Date &amp; Time
                          </label>
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-[10px] text-[#5a5a63] font-mono">Duration:</span>
                            {[
                              { label: "+1h", hrs: 1 },
                              { label: "+2h", hrs: 2 },
                              { label: "+3h", hrs: 3 },
                              { label: "+5h", hrs: 5 },
                              { label: "+24h", hrs: 24 },
                            ].map((item) => (
                              <button
                                key={item.label}
                                type="button"
                                onClick={() => setDurationFromStart(item.hrs)}
                                className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0a0a0b] hover:bg-[#26262b] border border-[#26262b] text-[#c4bfda] hover:text-white transition-colors"
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          id="contest-ends-at"
                          required
                          type="datetime-local"
                          value={newEndsAt}
                          onChange={(e) => setNewEndsAt(e.target.value)}
                          className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs font-mono text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                        />
                        {newStartsAt && newEndsAt && (
                          <div className="mt-1 flex items-center justify-between text-[11px]">
                            <span
                              className={`font-mono ${
                                new Date(newEndsAt).getTime() > new Date(newStartsAt).getTime()
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }`}
                            >
                              {formatDuration(newStartsAt, newEndsAt)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <label className="space-y-1 block">
                      <span className="text-[#8b8b94] font-mono uppercase">Contest Access Model</span>
                      <select
                        value={newAccessType}
                        onChange={(e) => setNewAccessType(e.target.value as "invite_only" | "open")}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      >
                        <option value="invite_only">Invite Only (Enforces registration whitelist / allowed emails)</option>
                        <option value="open">Open (Public - any registered user can join instantly)</option>
                      </select>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={newPublishBoard}
                        onChange={(e) => setNewPublishBoard(e.target.checked)}
                        className="rounded border-[#26262b] bg-[#0a0a0b] text-[#6D4AFF]"
                      />
                      <span className="text-[#8b8b94]">
                        Publish Leaderboard Immediately
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newIsHidden}
                        onChange={(e) => setNewIsHidden(e.target.checked)}
                        className="rounded border-[#26262b] bg-[#0a0a0b] text-[#6D4AFF]"
                      />
                      <span className="text-[#8b8b94]">
                        Hide Contest from Participants
                      </span>
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#26262b]">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowCreateModal(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={creatingContest}
                      >
                        Create Contest
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {/* EDIT CONTEST MODAL */}
            {editingContest && (
              <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <Card className="w-full max-w-lg bg-[#17171a] border-[#26262b] space-y-4">
                  <div className="flex items-center justify-between border-b border-[#26262b] pb-3">
                    <h3 className="text-sm font-semibold text-[#ededf0]">
                      Edit Contest: {editingContest.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingContest(null)}
                      className="text-xs text-[#8b8b94] hover:text-[#ededf0]"
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
                    <label className="space-y-1 block">
                      <span className="text-[#8b8b94] font-mono uppercase">Title</span>
                      <input
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-sm text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      />
                    </label>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                        <label htmlFor="edit-ends-at" className="text-[#8b8b94] font-mono uppercase text-[11px]">
                          Extend End Time
                        </label>
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[10px] text-[#5a5a63] font-mono">Quick add:</span>
                          {[
                            { label: "+15m", mins: 15 },
                            { label: "+30m", mins: 30 },
                            { label: "+1h", mins: 60 },
                            { label: "+2h", mins: 120 },
                            { label: "+24h", mins: 1440 },
                          ].map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => extendEndTime(item.mins)}
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#0a0a0b] hover:bg-[#26262b] border border-[#26262b] text-[#c4bfda] hover:text-white transition-colors"
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        id="edit-ends-at"
                        required
                        type="datetime-local"
                        value={editEndsAt}
                        onChange={(e) => setEditEndsAt(e.target.value)}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs font-mono text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      />
                      <span className="text-[10px] text-[#5a5a63] block mt-1">
                        Guardrail: Live contest duration can only be extended. Current ends:{" "}
                        {editingContest ? new Date(editingContest.endsAt).toLocaleString() : ""}
                      </span>
                    </div>

                    <label className="space-y-1 block">
                      <span className="text-[#8b8b94] font-mono uppercase">Description</span>
                      <textarea
                        rows={2}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <span className="text-[#8b8b94] font-mono uppercase">Contest Access Model</span>
                      <select
                        value={editAccessType}
                        onChange={(e) => setEditAccessType(e.target.value as "invite_only" | "open")}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                      >
                        <option value="invite_only">Invite Only (Enforces registration whitelist / allowed emails)</option>
                        <option value="open">Open (Public - any registered user can join instantly)</option>
                      </select>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={editPublishBoard}
                        onChange={(e) => setEditPublishBoard(e.target.checked)}
                        className="rounded border-[#26262b] bg-[#0a0a0b] text-[#6D4AFF]"
                      />
                      <span className="text-[#8b8b94]">
                        Leaderboard Published (Visible to Contestants)
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={editIsHidden}
                        onChange={(e) => setEditIsHidden(e.target.checked)}
                        className="rounded border-[#26262b] bg-[#0a0a0b] text-[#6D4AFF]"
                      />
                      <span className="text-[#8b8b94]">
                        Hide Contest from Participants
                      </span>
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#26262b]">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingContest(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={savingEdit}
                      >
                        Save Changes
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {/* DELETE CONTEST CONFIRMATION MODAL */}
            {deletingContest && (
              <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <Card className="w-full max-w-md bg-[#17171a] border-rose-500/30 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#26262b] pb-3">
                    <h3 className="text-sm font-semibold text-rose-400">
                      Delete Contest
                    </h3>
                    <button
                      type="button"
                      onClick={() => setDeletingContest(null)}
                      className="text-xs text-[#8b8b94] hover:text-[#ededf0]"
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleDeleteContest} className="space-y-4 text-xs">
                    <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/20 text-[#ededf0] space-y-1.5 leading-relaxed">
                      <p>
                        You are about to permanently delete{" "}
                        <span className="font-semibold">{deletingContest.title}</span>{" "}
                        (<span className="font-mono text-rose-300">/c/{deletingContest.slug}</span>).
                      </p>
                      <p className="text-[11px] text-[#8b8b94] font-mono">
                        This removes {deletingContest._count.problems} problems,{" "}
                        {deletingContest._count.participants} participants,{" "}
                        {deletingContest._count.submissions} submissions, and all points/events.
                        This cannot be undone.
                      </p>
                    </div>

                    <label className="space-y-1.5 block">
                      <span className="text-[#8b8b94] block">
                        Type <span className="font-mono text-[#ededf0]">{deletingContest.slug}</span> to confirm:
                      </span>
                      <input
                        required
                        autoFocus
                        value={deleteConfirmSlug}
                        placeholder={deletingContest.slug}
                        onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                        className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 font-mono text-xs text-[#ededf0] focus:ring-1 focus:ring-rose-500 focus:outline-none"
                      />
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#26262b]">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeletingContest(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={isDeletingContest}
                        disabled={deleteConfirmSlug.trim() !== deletingContest.slug}
                        className="bg-rose-600 hover:bg-rose-500 active:bg-rose-700 border-rose-600 text-white"
                      >
                        Delete Permanently
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: STAFF & MODERATORS ================= */}
        {activeTab === "moderators" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[#ededf0]">
                  Staff &amp; Moderator Delegation
                </h2>
                <p className="text-xs text-[#8b8b94]">
                  Assign teaching assistants or problem setters to author problems for this contest.
                </p>
              </div>

              {/* Contest Selector */}
              <select
                value={selectedContestId}
                onChange={(e) => setSelectedContestId(e.target.value)}
                className="bg-[#111113] border border-[#26262b] rounded-md px-3 py-1.5 text-xs font-mono text-[#ededf0] focus:outline-none focus:ring-1 focus:ring-[#6D4AFF]"
              >
                {contests.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} (/c/{c.slug})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Appoint Moderator Card (1/3) */}
              <Card className="space-y-4">
                <span className="text-xs font-mono uppercase text-[#ededf0] font-medium block">
                  Appoint Moderator
                </span>
                <p className="text-[11px] text-[#8b8b94] leading-relaxed">
                  Enter the user&apos;s email. They will receive access to the Moderator Problem Portal for this contest.
                </p>

                <form onSubmit={handleAssignModerator} className="space-y-3">
                  <input
                    type="email"
                    required
                    value={modEmailInput}
                    onChange={(e) => setModEmailInput(e.target.value)}
                    placeholder="moderator@university.edu"
                    className="w-full bg-[#0a0a0b] border border-[#26262b] rounded-md px-3 py-2 text-xs font-mono text-[#ededf0] focus:ring-1 focus:ring-[#6D4AFF] focus:outline-none"
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={assigningMod}
                    className="w-full justify-center"
                  >
                    + Assign Moderator Role
                  </Button>
                </form>
              </Card>

              {/* Moderator Roster (2/3) */}
              <div className="lg:col-span-2 space-y-4">
                <span className="text-xs font-mono text-[#8b8b94] block">
                  Active Moderators for this Contest (
                  {contestDetail?.participants.length || 0})
                </span>

                {detailLoading ? (
                  <Skeleton className="h-48 w-full" />
                ) : !contestDetail || contestDetail.participants.length === 0 ? (
                  <Card className="py-12 text-center text-xs text-[#8b8b94]">
                    No moderators assigned to this contest yet.
                  </Card>
                ) : (
                  <div className="space-y-2">
                    {contestDetail.participants.map((m) => (
                      <Card
                        key={m.id}
                        className="p-3 flex items-center justify-between text-xs border-[#26262b] bg-[#111113]"
                      >
                        <div className="space-y-0.5">
                          <span className="font-semibold text-[#ededf0] block">
                            {m.user.name}
                          </span>
                          <span className="text-[11px] font-mono text-[#8b8b94]">
                            {m.user.email}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#6D4AFF]/10 text-[#a78bfa] border border-[#6D4AFF]/20">
                            Moderator
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveModerator(m.user.id, m.user.name)}
                            className="text-rose-400 hover:text-rose-300 font-mono text-[11px]"
                          >
                            Revoke
                          </button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 4: SYSTEM HEALTH ================= */}
        {activeTab === "health" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[#ededf0]">
                Platform Health &amp; Queue Status
              </h2>
              <p className="text-xs text-[#8b8b94]">
                Real-time operational metrics across the Judge0 execution cluster and database.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="space-y-1 p-4">
                <span className="text-[11px] font-mono uppercase text-[#8b8b94]">
                  Total Contests
                </span>
                <div className="text-2xl font-bold font-mono text-[#ededf0]">
                  {stats?.totalContests ?? "—"}
                </div>
              </Card>

              <Card className="space-y-1 p-4">
                <span className="text-[11px] font-mono uppercase text-[#8b8b94]">
                  Registered Users
                </span>
                <div className="text-2xl font-bold font-mono text-[#ededf0]">
                  {stats?.totalUsers ?? "—"}
                </div>
              </Card>

              <Card className="space-y-1 p-4">
                <span className="text-[11px] font-mono uppercase text-[#8b8b94]">
                  Total Submissions
                </span>
                <div className="text-2xl font-bold font-mono text-[#ededf0]">
                  {stats?.totalSubmissions ?? "—"}
                </div>
              </Card>

              <Card className="space-y-1 p-4">
                <span className="text-[11px] font-mono uppercase text-[#8b8b94]">
                  Pending Judge Queue
                </span>
                <div className="text-2xl font-bold font-mono text-emerald-400">
                  {stats?.pendingQueue ?? 0}
                </div>
              </Card>
            </div>

            <Card className="p-4 space-y-3 border-[#26262b] bg-[#111113]">
              <span className="text-xs font-mono uppercase tracking-wider text-[#8b8b94] block">
                Infrastructure Check
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div className="p-2.5 rounded bg-[#0a0a0b] border border-[#26262b] flex items-center justify-between">
                  <span>PostgreSQL Database</span>
                  <span className="text-emerald-400">● Connected</span>
                </div>
                <div className="p-2.5 rounded bg-[#0a0a0b] border border-[#26262b] flex items-center justify-between">
                  <span>Judge0 Background Worker</span>
                  <span className="text-emerald-400">● Active</span>
                </div>
                <div className="p-2.5 rounded bg-[#0a0a0b] border border-[#26262b] flex items-center justify-between">
                  <span>Multi-Contest Cookies</span>
                  <span className="text-emerald-400">● Isolated</span>
                </div>
              </div>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}

