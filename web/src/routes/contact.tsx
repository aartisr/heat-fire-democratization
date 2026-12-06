import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CADRE_ROLE_LABELS,
  COMMUNITY_TOOLKIT_ITEMS,
  RESEARCH_FRONTIERS,
  SAMPLE_COMMUNITY_DISPATCHES,
  deleteCustomCadreMember,
  exportCadreMembersJson,
  exportCadreMembersMarkdown,
  generateCivicPetitionMarkdown,
  loadCadreMembers,
  observationClaims,
  saveCustomCadreMember,
  toContributionMarkdown,
  type CadreMember,
  type CadreRoleCategory,
  type CommunityDispatchTicket,
  type CommunityToolkitItem,
  type ObservationClaim,
  type ResearchFrontier,
} from "../lib/contribution-network";
import { Award, BookOpen, Check, Copy, Download, ExternalLink, FileText, Globe, HeartHandshake, MapPin, Plus, ShieldCheck, Sigma, Sliders, Sparkles, Trash2, Waves } from "../components/legacy-icons";
import "./collaborate.css";

const repositoryUrl = "https://github.com/aartisr/urban-heat-democratization";
const authorUrl = "https://ai-aarti.com/";

export function ContactPage() {
  const [cadreList, setCadreList] = useState<CadreMember[]>(() => loadCadreMembers());
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [activeToolkitModal, setActiveToolkitModal] = useState<CommunityToolkitItem | null>(null);
  const [activeFrontierModal, setActiveFrontierModal] = useState<ResearchFrontier | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeDesk, setActiveDesk] = useState<"cadre" | "dispatch" | "frontiers" | "toolkit">("cadre");
  const [showAllCadre, setShowAllCadre] = useState(false);

  // New Mentor Form State
  const [newMentor, setNewMentor] = useState({
    name: "",
    title: "",
    roleCategory: "academic-math" as CadreRoleCategory,
    organization: "",
    location: "",
    focusArea: "",
    bio: "",
    impactNote: "",
    contactUrl: "",
    badge: "Research Leadership Fellow",
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Community Dispatch State
  const [dispatchDraft, setDispatchDraft] = useState<Partial<CommunityDispatchTicket>>({
    neighborhood: "Dorchester",
    city: "Boston, MA",
    publicIntersection: "Dorchester Ave & Park St",
    claim: "hot_waiting_area",
    claimLabel: "Potentially hot waiting or walking area",
    observedTempC: 43.5,
    affectedGroups: "Senior transit riders, children, and bus commuters without shade",
    proposedRemedy: "Rapid installation of reflective bus shelter canopy & street tree pit",
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Filtered Cadre List
  const filteredCadre = useMemo(() => {
    return cadreList.filter((m) => {
      const matchesQuery =
        !searchQuery.trim() ||
        m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.organization.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.focusArea.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.bio.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesQuery) return false;

      if (selectedRole === "all") return true;
      if (selectedRole === "custom") return Boolean(m.isCustom);
      return m.roleCategory === selectedRole;
    });
  }, [cadreList, searchQuery, selectedRole]);
  const visibleCadre = showAllCadre || searchQuery.trim() || selectedRole !== "all" ? filteredCadre : filteredCadre.slice(0, 4);

  // Role Counts
  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { all: cadreList.length, custom: 0 };
    cadreList.forEach((m) => {
      counts[m.roleCategory] = (counts[m.roleCategory] ?? 0) + 1;
      if (m.isCustom) counts.custom += 1;
    });
    return counts;
  }, [cadreList]);

  // Add Cadre Handler
  const handleAddMentorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMentor.name.trim()) {
      setFormError("Please provide the mentor or contributor's full name.");
      return;
    }
    if (!newMentor.organization.trim()) {
      setFormError("Please specify their affiliation, school, or community organization.");
      return;
    }
    if (!newMentor.bio.trim()) {
      setFormError("Please write a brief bio or description of their contribution.");
      return;
    }

    const saved = saveCustomCadreMember({
      name: newMentor.name.trim(),
      title: newMentor.title.trim() || "Community Fellow",
      roleCategory: newMentor.roleCategory,
      roleLabel: CADRE_ROLE_LABELS[newMentor.roleCategory],
      organization: newMentor.organization.trim(),
      location: newMentor.location.trim() || "Global / Open Source",
      focusArea: newMentor.focusArea.trim() || "Urban Heat Democratization",
      bio: newMentor.bio.trim(),
      impactNote: newMentor.impactNote.trim() || "Active contributor advancing open urban heat equity.",
      contactUrl: newMentor.contactUrl.trim() || undefined,
      badge: newMentor.badge.trim() || "Research Leadership Contributor",
    });

    setCadreList((prev) => [saved, ...prev]);
    setIsAddModalOpen(false);
    setNewMentor({
      name: "",
      title: "",
      roleCategory: "academic-math",
      organization: "",
      location: "",
      focusArea: "",
      bio: "",
      impactNote: "",
      contactUrl: "",
      badge: "Research Leadership Fellow",
    });
    setFormError(null);
    showToast(`Added ${saved.name} to the Research Leadership Network!`);
  };

  const handleDeleteMember = (id: string, name: string) => {
    if (confirm(`Remove ${name} from your local Cadre registry?`)) {
      deleteCustomCadreMember(id);
      setCadreList((prev) => prev.filter((m) => m.id !== id));
      showToast(`Removed ${name} from Cadre.`);
    }
  };

  const handleExportCadreJson = () => {
    const json = exportCadreMembersJson(cadreList);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `urban-heat-cadre-roster-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded Cadre Roster JSON.");
  };

  const handleExportCadreMarkdown = () => {
    const md = exportCadreMembersMarkdown(cadreList);
    navigator.clipboard.writeText(md).then(
      () => showToast("Copied Cadre Markdown to clipboard!"),
      () => showToast("Unable to copy to clipboard."),
    );
  };

  const generatedPetition = useMemo(() => {
    return generateCivicPetitionMarkdown(dispatchDraft);
  }, [dispatchDraft]);

  const handleCopyPetition = () => {
    navigator.clipboard.writeText(generatedPetition).then(
      () => showToast("Copied formal civic petition to clipboard!"),
      () => showToast("Failed to copy."),
    );
  };

  const handleCopyGitHubMarkdown = () => {
    const md = toContributionMarkdown({
      claim: (dispatchDraft.claim as ObservationClaim) || "shade_gap",
      publicPlace: `${dispatchDraft.publicIntersection || "Intersection"}, ${dispatchDraft.neighborhood || "District"}`,
      observedAt: "Midday peak heat window",
      observation: `Observed temperature: ${dispatchDraft.observedTempC || 40}°C. Affected groups: ${dispatchDraft.affectedGroups || "Residents"}. Proposed remedy: ${dispatchDraft.proposedRemedy || "Shade canopy"}.`,
      uncertainty: "Microclimate thermal shadow effects require field ground validation.",
      requestedStep: dispatchDraft.proposedRemedy || "Rapid shade review",
    });
    navigator.clipboard.writeText(md).then(
      () => showToast("Copied GitHub Issue markdown!"),
      () => showToast("Failed to copy."),
    );
  };

  const handleDownloadPetition = () => {
    const blob = new Blob([generatedPetition], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `civic-evidence-petition-${(dispatchDraft.neighborhood || "community").toLowerCase().replace(/\s+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded Civic Petition Markdown brief.");
  };

  const applyPreset = (preset: (typeof SAMPLE_COMMUNITY_DISPATCHES)[number]) => {
    setDispatchDraft({
      neighborhood: preset.neighborhood,
      city: preset.city,
      publicIntersection: preset.publicIntersection,
      claim: preset.claim,
      claimLabel: preset.claimLabel,
      observedTempC: preset.observedTempC,
      affectedGroups: preset.affectedGroups,
      proposedRemedy: preset.proposedRemedy,
    });
    showToast(`Loaded ${preset.neighborhood} corridor preset.`);
  };

  return (
    <section className="collaborate-page" aria-label="Collaborate & Research Leadership Fellowship">
      {/* Hero Section */}
      <header className="collaborate-hero" aria-labelledby="collaborate-title">
        <div>
          <span className="eyebrow" style={{ color: "#a7f3d0" }}>
            COLLABORATION DESK &amp; research-grade RESEARCH LEADERSHIP FELLOWSHIP
          </span>
          <h1 id="collaborate-title">
            Empower the Community.<br />
            <em>Advance the Science.</em>
          </h1>
          <p className="collaborate-hero-copy">
            A world-class, open-access fellowship uniting grassroots neighborhood stewards, youth STEM mentors,
            and leading mathematical researchers to eliminate urban heat mortality through transparent,
            provable science.
          </p>
          <div className="collaborate-hero-actions">
            <button
              type="button"
              className="button-link"
              onClick={() => setIsAddModalOpen(true)}
              style={{ background: "#eafff8", color: "#064e49" }}
            >
              + Nominate / Add Mentor
            </button>
            <a
              href="#community-dispatch"
              className="button-link secondary"
              onClick={() => setActiveDesk("dispatch")}
              style={{ borderColor: "rgba(220, 255, 248, 0.5)", color: "#effffc" }}
            >
              File Community Dispatch
            </a>
            <a
              href="#research-frontiers"
              className="button-link secondary"
              onClick={() => setActiveDesk("frontiers")}
              style={{ borderColor: "rgba(220, 255, 248, 0.5)", color: "#effffc" }}
            >
              Research Frontiers
            </a>
          </div>
        </div>

        <aside className="collaborate-signal-card" aria-label="The Working Standard">
          <span className="eyebrow" style={{ color: "#a7f3d0" }}>THE WORKING STANDARD</span>
          <h3>Open Evidence · Local Wisdom · Accountable Action</h3>
          <p>
            Every contribution—from a high school student measuring surface heat with an infrared sensor
            to a mathematician bounding normalized graph Laplacians—makes cooling decisions verifiable and humane.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 4 }}>
            <a
              href={`${repositoryUrl}/issues`}
              target="_blank"
              rel="noreferrer"
              style={{ color: "#8cf3d7", fontSize: 13, fontWeight: 700, textDecoration: "none" }}
            >
              View GitHub Issues ↗
            </a>
            <span style={{ color: "rgba(255,255,255,0.4)" }}>·</span>
            <a
              href={authorUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: "#8cf3d7", fontSize: 13, fontWeight: 700, textDecoration: "none" }}
            >
              Contact Aarti S Ravikumar ↗
            </a>
          </div>
        </aside>
      </header>

      {/* Research Leadership Precision KPI Telemetry */}
      <div className="collaborate-kpi-strip" aria-label="Cadre telemetry">
        <div className="collaborate-kpi-card">
          <span className="collaborate-kpi-label">Active Research Leadership Fellows</span>
          <strong className="collaborate-kpi-val">{cadreList.length}</strong>
          <span className="collaborate-kpi-sub">
            {roleCounts.founding || 2} Founding · {roleCounts.custom || 0} Community Added
          </span>
        </div>
        <div className="collaborate-kpi-card">
          <span className="collaborate-kpi-label">Research Frontiers</span>
          <strong className="collaborate-kpi-val">{RESEARCH_FRONTIERS.length}</strong>
          <span className="collaborate-kpi-sub">Cheeger Bounds, LST, Submodular, LoRaWAN</span>
        </div>
        <div className="collaborate-kpi-card">
          <span className="collaborate-kpi-label">Community Defense Kits</span>
          <strong className="collaborate-kpi-val">{COMMUNITY_TOOLKIT_ITEMS.length}</strong>
          <span className="collaborate-kpi-sub">Open-Source Playbooks &amp; Protocols</span>
        </div>
        <div className="collaborate-kpi-card">
          <span className="collaborate-kpi-label">Open Governance</span>
          <strong className="collaborate-kpi-val">100%</strong>
          <span className="collaborate-kpi-sub">Public Repos, Zero Telemetry, Non-Extractive</span>
        </div>
      </div>

      <nav className="collaborate-desk-nav" aria-label="Collaboration workspaces">
        {([
          ["cadre", "People & mentors"],
          ["dispatch", "File a heat dispatch"],
          ["frontiers", "Research tracks"],
          ["toolkit", "Community toolkit"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className={activeDesk === id ? "is-active" : ""} aria-pressed={activeDesk === id} onClick={() => setActiveDesk(id)}>{label}</button>
        ))}
      </nav>

      {/* Research Leadership Network (Flexible Mentors & Contributors Registry) */}
      <section className="collaborate-section" id="cadre-registry" aria-labelledby="cadre-heading" hidden={activeDesk !== "cadre"}>
        <div className="collaborate-section-header">
          <div className="collaborate-section-title-group">
            <span className="eyebrow">THE CADRE OF EXCELLENCE</span>
            <h2 id="cadre-heading">Mentors, Scientists &amp; Community Stewards</h2>
            <p>
              A flexible, transparent fellowship bridging advanced mathematical graph theory with grassroots
              climate leadership. Add mentors, review bios, or download the full roster.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="button-link"
              onClick={() => setIsAddModalOpen(true)}
              style={{ padding: "8px 14px", fontSize: 13 }}
            >
              + Add Mentor / Contributor
            </button>
            <button
              type="button"
              className="button-link secondary"
              onClick={handleExportCadreJson}
              style={{ padding: "8px 14px", fontSize: 13 }}
            >
              Export JSON
            </button>
            <button
              type="button"
              className="button-link secondary"
              onClick={handleExportCadreMarkdown}
              style={{ padding: "8px 14px", fontSize: 13 }}
            >
              Copy Markdown
            </button>
          </div>
        </div>

        {/* Controls Bar: Search & Category Filter Tabs */}
        <div className="cadre-controls-bar">
          <div className="cadre-search-wrap">
            <input
              type="text"
              placeholder="Search mentors by name, affiliation, or research focus..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="cadre-search-input"
              aria-label="Search cadre members"
            />
          </div>
          <div className="cadre-filter-tabs" role="tablist" aria-label="Cadre role categories">
            <button
              type="button"
              onClick={() => setSelectedRole("all")}
              className={`cadre-filter-btn ${selectedRole === "all" ? "is-active" : ""}`}
            >
              All ({cadreList.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedRole("founding")}
              className={`cadre-filter-btn ${selectedRole === "founding" ? "is-active" : ""}`}
            >
              Founding ({roleCounts.founding || 0})
            </button>
            <button
              type="button"
              onClick={() => setSelectedRole("academic-math")}
              className={`cadre-filter-btn ${selectedRole === "academic-math" ? "is-active" : ""}`}
            >
              Math &amp; Science ({roleCounts["academic-math"] || 0})
            </button>
            <button
              type="button"
              onClick={() => setSelectedRole("community-steward")}
              className={`cadre-filter-btn ${selectedRole === "community-steward" ? "is-active" : ""}`}
            >
              Community ({roleCounts["community-steward"] || 0})
            </button>
            <button
              type="button"
              onClick={() => setSelectedRole("youth-mentor")}
              className={`cadre-filter-btn ${selectedRole === "youth-mentor" ? "is-active" : ""}`}
            >
              Youth &amp; STEM ({roleCounts["youth-mentor"] || 0})
            </button>
            <button
              type="button"
              onClick={() => setSelectedRole("civic-tech")}
              className={`cadre-filter-btn ${selectedRole === "civic-tech" ? "is-active" : ""}`}
            >
              Civic Tech ({roleCounts["civic-tech"] || 0})
            </button>
            {roleCounts.custom > 0 && (
              <button
                type="button"
                onClick={() => setSelectedRole("custom")}
                className={`cadre-filter-btn ${selectedRole === "custom" ? "is-active" : ""}`}
              >
                Community Added ({roleCounts.custom})
              </button>
            )}
          </div>
        </div>

        {/* Cadre Cards Grid */}
        <div className="cadre-grid">
          {visibleCadre.map((member) => (
            <article
              key={member.id}
              className={`cadre-card ${member.isFounding ? "is-founding" : ""} ${member.isCustom ? "is-custom" : ""}`}
            >
              <div className="cadre-card-top">
                <div className="cadre-avatar" aria-hidden="true">
                  {member.avatarInitials || member.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="cadre-card-meta">
                  <h3>{member.name}</h3>
                  <p className="cadre-card-title">{member.title}</p>
                  <p className="cadre-card-org">
                    {member.organization} · {member.location}
                  </p>
                </div>
              </div>

              <div className="cadre-badge-row">
                <span
                  className={`cadre-badge ${member.isFounding ? "badge-founding" : member.isCustom ? "badge-custom" : ""}`}
                >
                  {member.badge}
                </span>
                <span className="cadre-badge">{member.roleLabel}</span>
              </div>

              <div className="cadre-focus-label">
                <strong>Focus:</strong> {member.focusArea}
              </div>

              <p className="cadre-bio">{member.bio}</p>

              <div className="cadre-impact-box">
                <strong>Platform Impact:</strong>
                {member.impactNote}
              </div>

              <div className="cadre-card-footer">
                {member.contactUrl ? (
                  <a
                    href={member.contactUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="cadre-link"
                  >
                    Public Record / Affiliation ↗
                  </a>
                ) : (
                  <span style={{ fontSize: 11.5, color: "#64748b" }}>Research Leadership Fellow</span>
                )}

                {member.isCustom && (
                  <button
                    type="button"
                    onClick={() => handleDeleteMember(member.id, member.name)}
                    className="cadre-delete-btn"
                  >
                    Remove
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
        {!showAllCadre && !searchQuery.trim() && selectedRole === "all" && filteredCadre.length > visibleCadre.length ? (
          <button type="button" className="button-link secondary collaborate-show-all" onClick={() => setShowAllCadre(true)}>
            Show all {filteredCadre.length} people
          </button>
        ) : null}
      </section>

      {/* Moral Cornerstone: Enduring Pedagogical & Foundational Gratitude */}
      <section className="gratitude-monument-card" aria-label="Moral cornerstone and foundational mentorship">
        <div className="gratitude-monument-header">
          <div className="gratitude-seal-gold" aria-hidden="true">
            <span>∞</span>
          </div>
          <div>
            <span className="eyebrow" style={{ color: "#8a5518" }}>
              THE PEDAGOGICAL &amp; MORAL CORNERSTONE
            </span>
            <h2 style={{ margin: "2px 0 0", color: "#3a250d", fontSize: 28 }}>
              Every Rigorous Equation Begins with Human Encouragement.
            </h2>
          </div>
        </div>

        <blockquote className="gratitude-monument-quote">
          “The most enduring equations begin with someone who helps us believe we can understand them.”
        </blockquote>

        <div className="gratitude-honorees-grid">
          <article className="gratitude-honoree-box" aria-labelledby="mentor-shukla-title">
            <div className="gratitude-honoree-badge">Mathematics Mentor</div>
            <h3 id="mentor-shukla-title">Mrs. Siddhi Shukla</h3>
            <p className="gratitude-honoree-role">Algebra Teacher &amp; Mathematics Department Chair</p>
            <p className="gratitude-honoree-org">Pioneer Charter School of Science II · Saugus, MA</p>
            <p className="gratitude-honoree-desc">
              With sincere, enduring appreciation for nurturing mathematical curiosity, disciplined reasoning,
              and the fundamental conviction that rigorous proof is a public instrument for justice. Her guidance
              laid the intellectual foundation for the discrete Laplacians and Cheeger bottleneck algorithms
              deployed in this application.
            </p>
          </article>

          <article className="gratitude-honoree-box" aria-labelledby="parents-honoree-title">
            <div className="gratitude-honoree-badge">Founding Pillars &amp; Family Stewards</div>
            <h3 id="parents-honoree-title">Subasri Dorairaj &amp; Ramanjanappa Ravikumar</h3>
            <p className="gratitude-honoree-role">Founding Moral and Structural Foundation</p>
            <p className="gratitude-honoree-org">Greater Boston, MA</p>
            <p className="gratitude-honoree-desc">
              With deep, abiding gratitude for their unwavering belief, daily sacrifices, and steadfast encouragement.
              Their commitment to ethical living and service ensures this research remains uncompromised,
              freely accessible to all communities, and grounded in authentic human compassion.
            </p>
          </article>
        </div>
      </section>

      {/* Community Heat Action & Evidence Dispatch Studio */}
      <section className="collaborate-section" id="community-dispatch" aria-labelledby="dispatch-heading" hidden={activeDesk !== "dispatch"}>
        <div className="collaborate-section-header">
          <div className="collaborate-section-title-group">
            <span className="eyebrow">COMMUNITY HEAT ACTION STUDIO</span>
            <h2 id="dispatch-heading">File a Community Heat Dispatch &amp; Evidence Petition</h2>
            <p>
              Deliver actionable evidence to your local city council, transit authority, or parks department.
              Document extreme heat bottlenecks at bus stops, playgrounds, or walking corridors to demand
              cooling interventions.
            </p>
          </div>
          <div className="dispatch-presets-row">
            <span style={{ fontSize: 12, fontWeight: 700, color: "#405866" }}>Load Corridor Presets:</span>
            {SAMPLE_COMMUNITY_DISPATCHES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="dispatch-preset-btn"
                onClick={() => applyPreset(preset)}
              >
                {preset.neighborhood} ({preset.observedTempC}°C)
              </button>
            ))}
          </div>
        </div>

        <div className="dispatch-studio-card">
          {/* Dispatch Input Form */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ margin: "0 0 4px", fontSize: 18, color: "#102033" }}>
              1. Document Local Heat Island Observation
            </h3>

            <div className="cadre-form-grid">
              <div className="cadre-form-group">
                <label className="cadre-form-label">City / Municipality</label>
                <input
                  type="text"
                  value={dispatchDraft.city ?? ""}
                  onChange={(e) => setDispatchDraft((prev) => ({ ...prev, city: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Boston, MA or Phoenix, AZ"
                />
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Neighborhood / Sector</label>
                <input
                  type="text"
                  value={dispatchDraft.neighborhood ?? ""}
                  onChange={(e) => setDispatchDraft((prev) => ({ ...prev, neighborhood: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Dorchester or Chinatown"
                />
              </div>

              <div className="cadre-form-group col-span-2">
                <label className="cadre-form-label">
                  Public Intersection / Landmark (No residential street addresses)
                </label>
                <input
                  type="text"
                  value={dispatchDraft.publicIntersection ?? ""}
                  onChange={(e) => setDispatchDraft((prev) => ({ ...prev, publicIntersection: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Dorchester Ave & Park St (Near Route 18 bus stop)"
                />
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Nature of Heat Concern</label>
                <select
                  value={dispatchDraft.claim ?? "shade_gap"}
                  onChange={(e) => {
                    const found = observationClaims.find((c) => c.value === e.target.value);
                    setDispatchDraft((prev) => ({
                      ...prev,
                      claim: e.target.value as ObservationClaim,
                      claimLabel: found?.label ?? "Local observation",
                    }));
                  }}
                  className="cadre-form-select"
                >
                  {observationClaims.map((claim) => (
                    <option key={claim.value} value={claim.value}>
                      {claim.icon} {claim.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Observed Surface Temp (°C)</label>
                <input
                  type="number"
                  step="0.5"
                  value={dispatchDraft.observedTempC ?? 40}
                  onChange={(e) => setDispatchDraft((prev) => ({ ...prev, observedTempC: parseFloat(e.target.value) }))}
                  className="cadre-form-input"
                />
              </div>

              <div className="cadre-form-group col-span-2">
                <label className="cadre-form-label">Populations Most Impacted</label>
                <input
                  type="text"
                  value={dispatchDraft.affectedGroups ?? ""}
                  onChange={(e) => setDispatchDraft((prev) => ({ ...prev, affectedGroups: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Senior transit riders, preschool children, outdoor workers"
                />
              </div>

              <div className="cadre-form-group col-span-2">
                <label className="cadre-form-label">Requested Mitigation Remedy</label>
                <input
                  type="text"
                  value={dispatchDraft.proposedRemedy ?? ""}
                  onChange={(e) => setDispatchDraft((prev) => ({ ...prev, proposedRemedy: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. High-reflectance bus shelter canopy & street tree pit"
                />
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
              <Link
                to="/address-plan"
                className="button-link secondary"
                style={{ fontSize: 12, padding: "8px 12px" }}
              >
                Open in My Cooling Plan ↗
              </Link>
              <Link
                to="/mitigation-lab"
                className="button-link secondary"
                style={{ fontSize: 12, padding: "8px 12px" }}
              >
                Test in Mitigation Lab ↗
              </Link>
            </div>
          </div>

          {/* Generated Formal Evidence Petition Preview */}
          <div className="dispatch-preview-box">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 13, color: "#102033" }}>
                2. Generated Formal Civic Evidence Petition
              </strong>
              <span className="cadre-badge badge-custom">Council-Ready</span>
            </div>
            <pre>{generatedPetition}</pre>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto" }}>
              <button
                type="button"
                onClick={handleCopyPetition}
                className="button-link"
                style={{ fontSize: 12, padding: "8px 14px" }}
              >
                Copy Formal Petition
              </button>
              <button
                type="button"
                onClick={handleCopyGitHubMarkdown}
                className="button-link secondary"
                style={{ fontSize: 12, padding: "8px 14px" }}
              >
                Copy GitHub Markdown
              </button>
              <button
                type="button"
                onClick={handleDownloadPetition}
                className="button-link secondary"
                style={{ fontSize: 12, padding: "8px 14px" }}
              >
                Download (.md)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Research-Leadership Open Research & Mentorship Frontiers */}
      <section className="collaborate-section" id="research-frontiers" aria-labelledby="frontiers-heading" hidden={activeDesk !== "frontiers"}>
        <div className="collaborate-section-header">
          <div className="collaborate-section-title-group">
            <span className="eyebrow">RESEARCH-LEADERSHIP RESEARCH FRONTIERS</span>
            <h2 id="frontiers-heading">Four Open Mathematical &amp; Climatological Tracks</h2>
            <p>
              Collaborate directly on cutting-edge urban climate physics, spectral Cheeger invariants, and
              algorithmic fairness. Researchers, students, and postdocs are invited to co-author and review.
            </p>
          </div>
        </div>

        <div className="frontiers-grid">
          {RESEARCH_FRONTIERS.map((frontier) => (
            <article key={frontier.id} className="frontier-card">
              <span className="frontier-track-num">{frontier.trackNumber}</span>
              <h3>{frontier.title}</h3>
              <p className="frontier-lead">
                <strong>Lead:</strong> {frontier.leadAdvisor} · <em>{frontier.leadDiscipline}</em>
              </p>

              <div className="frontier-math-block">
                <code>{frontier.formalMath}</code>
              </div>

              <p className="frontier-hypothesis">
                <strong>Open Hypothesis:</strong> {frontier.openHypothesis}
              </p>

              <div className="frontier-skills-wrap">
                {frontier.mentorSkillsets.map((skill) => (
                  <span key={skill} className="frontier-skill-tag">
                    {skill}
                  </span>
                ))}
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <button
                  type="button"
                  className="button-link secondary"
                  style={{ fontSize: 12, padding: "6px 12px" }}
                  onClick={() => setActiveFrontierModal(frontier)}
                >
                  View Details &amp; Milestones
                </button>
                <a
                  href={`${repositoryUrl}/issues/new?title=[Research+Track]+${encodeURIComponent(frontier.title)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="button-link"
                  style={{ fontSize: 12, padding: "6px 12px" }}
                >
                  Join Track ↗
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Community Heat Defense Toolkit */}
      <section className="collaborate-section" id="community-toolkit" aria-labelledby="toolkit-heading" hidden={activeDesk !== "toolkit"}>
        <div className="collaborate-section-header">
          <div className="collaborate-section-title-group">
            <span className="eyebrow">COMMUNITY HEAT DEFENSE TOOLKIT</span>
            <h2 id="toolkit-heading">Downloadable Playbooks, Checklists &amp; School Labs</h2>
            <p>
              Free, open-source resources designed for neighborhood organizations, tenant councils, and science
              teachers to immediately organize community cooling defense.
            </p>
          </div>
        </div>

        <div className="toolkit-grid">
          {COMMUNITY_TOOLKIT_ITEMS.map((item) => (
            <article key={item.id} className="toolkit-card">
              <span className="toolkit-card-format">{item.fileFormat}</span>
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
              <ul className="toolkit-steps-list">
                {item.keySteps.slice(0, 3).map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
              <div className="toolkit-card-actions">
                <button
                  type="button"
                  className="button-link secondary"
                  style={{ fontSize: 12, padding: "6px 12px" }}
                  onClick={() => setActiveToolkitModal(item)}
                >
                  Read Protocol
                </button>
                <button
                  type="button"
                  className="button-link secondary"
                  style={{ fontSize: 12, padding: "6px 12px" }}
                  onClick={() => {
                    const blob = new Blob([item.contentMarkdown], { type: "text/markdown;charset=utf-8" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${item.id}.md`;
                    a.click();
                    URL.revokeObjectURL(url);
                    showToast(`Downloaded ${item.title} (.md)`);
                  }}
                >
                  Download (.md)
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Interactive Modal: Add Mentor / Contributor */}
      {isAddModalOpen && (
        <div
          className="cadre-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div className="cadre-modal-dialog">
            <div className="cadre-modal-header">
              <div>
                <h3 id="modal-title">Nominate or Add a Mentor / Contributor</h3>
                <p>
                  Expand the Research Leadership Network. Added members are saved locally and can be exported as part
                  of the official project roster.
                </p>
              </div>
              <button
                type="button"
                className="cadre-close-btn"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div
                style={{
                  background: "#fef2f2",
                  color: "#991b1b",
                  padding: "10px 14px",
                  borderRadius: 10,
                  fontSize: 12.5,
                  marginBottom: 16,
                  border: "1px solid #fecaca",
                }}
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleAddMentorSubmit} className="cadre-form-grid">
              <div className="cadre-form-group">
                <label className="cadre-form-label">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newMentor.name}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, name: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Dr. Maya Lin, Ph.D. or Mateo Gomez"
                />
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Title / Role</label>
                <input
                  type="text"
                  value={newMentor.title}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, title: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Associate Professor of Mathematics"
                />
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Cadre Category *</label>
                <select
                  value={newMentor.roleCategory}
                  onChange={(e) =>
                    setNewMentor((prev) => ({ ...prev, roleCategory: e.target.value as CadreRoleCategory }))
                  }
                  className="cadre-form-select"
                >
                  <option value="academic-math">Academic &amp; Mathematical Advisor</option>
                  <option value="community-steward">Community &amp; Grassroots Steward</option>
                  <option value="youth-mentor">Academic &amp; Youth Mentor</option>
                  <option value="civic-tech">Civic Tech &amp; Cartographer</option>
                  <option value="public-health">Public Health &amp; Policy Fellow</option>
                </select>
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Distinction Tag / Badge</label>
                <input
                  type="text"
                  value={newMentor.badge}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, badge: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Research Fellow, Youth Ambassador"
                />
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Affiliation / School / Org *</label>
                <input
                  type="text"
                  required
                  value={newMentor.organization}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, organization: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. University Department or Neighborhood Coalition"
                />
              </div>

              <div className="cadre-form-group">
                <label className="cadre-form-label">Location</label>
                <input
                  type="text"
                  value={newMentor.location}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, location: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Boston, MA or Global"
                />
              </div>

              <div className="cadre-form-group col-span-2">
                <label className="cadre-form-label">Primary Area of Mentorship / Focus</label>
                <input
                  type="text"
                  value={newMentor.focusArea}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, focusArea: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Spectral Graph Laplacians, Tree Canopy Survival, Heat Epidemiology"
                />
              </div>

              <div className="cadre-form-group col-span-2">
                <label className="cadre-form-label">Bio / Contribution Statement *</label>
                <textarea
                  required
                  value={newMentor.bio}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, bio: e.target.value }))}
                  className="cadre-form-textarea"
                  placeholder="Describe their background, expertise, and why their guidance is invaluable to public-interest urban heat resilience."
                />
              </div>

              <div className="cadre-form-group col-span-2">
                <label className="cadre-form-label">Platform Impact / Endorsement Note</label>
                <input
                  type="text"
                  value={newMentor.impactNote}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, impactNote: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="e.g. Advising on submodular tree planting algorithms."
                />
              </div>

              <div className="cadre-form-group col-span-2">
                <label className="cadre-form-label">Public Website / GitHub / ORCID Link</label>
                <input
                  type="url"
                  value={newMentor.contactUrl}
                  onChange={(e) => setNewMentor((prev) => ({ ...prev, contactUrl: e.target.value }))}
                  className="cadre-form-input"
                  placeholder="https://..."
                />
              </div>

              <div className="cadre-form-actions col-span-2">
                <button
                  type="button"
                  className="button-link secondary"
                  onClick={() => setIsAddModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="button-link">
                  Save to Cadre Registry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Read Toolkit Protocol */}
      {activeToolkitModal && (
        <div
          className="cadre-modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveToolkitModal(null);
          }}
        >
          <div className="cadre-modal-dialog">
            <div className="cadre-modal-header">
              <div>
                <span className="cadre-badge badge-custom">{activeToolkitModal.fileFormat}</span>
                <h3 style={{ marginTop: 6 }}>{activeToolkitModal.title}</h3>
                <p>{activeToolkitModal.subtitle}</p>
              </div>
              <button
                type="button"
                className="cadre-close-btn"
                onClick={() => setActiveToolkitModal(null)}
              >
                ✕
              </button>
            </div>
            <pre
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                padding: 16,
                borderRadius: 12,
                fontFamily: "ui-monospace, monospace",
                fontSize: 12,
                whiteSpace: "pre-wrap",
                maxHeight: "50vh",
                overflowY: "auto",
              }}
            >
              {activeToolkitModal.contentMarkdown}
            </pre>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button
                type="button"
                className="button-link secondary"
                onClick={() => {
                  navigator.clipboard.writeText(activeToolkitModal.contentMarkdown);
                  showToast("Copied protocol to clipboard!");
                }}
              >
                Copy Markdown
              </button>
              <button
                type="button"
                className="button-link"
                onClick={() => {
                  const blob = new Blob([activeToolkitModal.contentMarkdown], { type: "text/markdown;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${activeToolkitModal.id}.md`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast("Downloaded markdown protocol.");
                }}
              >
                Download Protocol
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Research Frontier Milestones */}
      {activeFrontierModal && (
        <div
          className="cadre-modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveFrontierModal(null);
          }}
        >
          <div className="cadre-modal-dialog">
            <div className="cadre-modal-header">
              <div>
                <span className="frontier-track-num">{activeFrontierModal.trackNumber}</span>
                <h3 style={{ marginTop: 4 }}>{activeFrontierModal.title}</h3>
                <p>
                  <strong>Lead:</strong> {activeFrontierModal.leadAdvisor} · {activeFrontierModal.leadDiscipline}
                </p>
              </div>
              <button
                type="button"
                className="cadre-close-btn"
                onClick={() => setActiveFrontierModal(null)}
              >
                ✕
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <strong style={{ fontSize: 13, color: "#102033" }}>Mathematical Formulation:</strong>
                <div className="frontier-math-block" style={{ marginTop: 6 }}>
                  <code>{activeFrontierModal.formalMath}</code>
                </div>
              </div>

              <div>
                <strong style={{ fontSize: 13, color: "#102033" }}>Open Hypothesis:</strong>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#334155", lineHeight: 1.55 }}>
                  {activeFrontierModal.openHypothesis}
                </p>
              </div>

              <div>
                <strong style={{ fontSize: 13, color: "#102033" }}>Active Milestones &amp; Code References:</strong>
                <ul style={{ margin: "6px 0 0", paddingLeft: 20, fontSize: 12.5, color: "#334155", lineHeight: 1.6 }}>
                  {activeFrontierModal.milestones.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
                <p style={{ fontSize: 12, color: "#64748b", marginTop: 8 }}>
                  <strong>Codebase Anchor:</strong> <code>{activeFrontierModal.codeReference}</code>
                </p>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
              <button
                type="button"
                className="button-link secondary"
                onClick={() => setActiveFrontierModal(null)}
              >
                Close
              </button>
              <a
                href={`${repositoryUrl}/issues/new?title=[Research+Co-Author]+${encodeURIComponent(activeFrontierModal.title)}`}
                target="_blank"
                rel="noreferrer"
                className="button-link"
              >
                Apply to Mentor or Co-Author ↗
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Message */}
      {toastMessage && (
        <div className="collaborate-toast" role="status" aria-live="polite">
          <Check width={18} height={18} />
          <span>{toastMessage}</span>
        </div>
      )}
    </section>
  );
}

export default ContactPage;
