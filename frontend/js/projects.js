/**
 * ECOBUILD AI — My Projects Management Controller
 */

const ProjectsPage = (() => {
  let allProjects = [];
  let renameTargetId = null;
  let deleteTargetId = null;

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function renderList() {
    const query = ($("project-search-input")?.value || "").trim().toLowerCase();
    const list = allProjects.filter((p) => {
      if (!query) return true;
      return (
        p.name.toLowerCase().includes(query) ||
        (p.spec?.description || "").toLowerCase().includes(query) ||
        String(p.building_type || "").toLowerCase().includes(query)
      );
    });

    const container = $("projects-grid");
    if (!list.length) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>${allProjects.length ? "No matching projects" : "No saved projects yet"}</h3>
          <p>${
            allProjects.length
              ? "Try clearing your search filter."
              : "Open the Design Studio to create and save your first sustainable building."
          }</p>
          <a href="/studio.html?preset=acceptance" class="btn btn-primary">Create New Building</a>
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map((p) => {
        const within = p.analysis?.cost?.within_budget;
        const badge =
          within === true
            ? `<span class="badge badge-ok">Within budget</span>`
            : within === false
              ? `<span class="badge badge-warn">Over budget</span>`
              : `<span class="badge badge-neutral">Saved</span>`;

        const mats = p.spec?.materials || {};
        const matLabels = [mats.cement, mats.blocks, mats.steel, mats.glass]
          .filter(Boolean)
          .map((m) => `<span class="badge badge-neutral">${esc(m.replaceAll("_", " "))}</span>`)
          .join("");

        const optBadge = p.optimisation?.feasible
          ? `<span class="badge badge-ok">${p.optimisation.pareto_count} Pareto pts</span>`
          : "";

        return `
          <article class="project-card">
            <div class="project-card-top">
              <div>
                <h3>${esc(p.name)}</h3>
                <div class="project-meta">
                  ${p.floors} floors · ${p.length}m × ${p.width}m · ${p.spec?.bedrooms ?? "—"} bed · Updated ${EcoBuild.formatDate(p.updated_at)}
                </div>
              </div>
              <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.25rem;">
                ${badge}
                ${optBadge}
              </div>
            </div>

            <div class="project-stats tabular">
              <div>
                <div class="project-stat-label">Estimated Cost</div>
                <div class="project-stat-val">${EcoBuild.formatINR(p.estimated_cost)}</div>
              </div>
              <div>
                <div class="project-stat-label">Target Budget</div>
                <div class="project-stat-val">${EcoBuild.formatINR(p.budget)}</div>
              </div>
              <div>
                <div class="project-stat-label">Embodied Carbon</div>
                <div class="project-stat-val">${EcoBuild.formatNumber(p.current_carbon, 0)} kgCO₂e</div>
              </div>
              <div>
                <div class="project-stat-label">Carbon Saved</div>
                <div class="project-stat-val">${
                  p.carbon_saved && p.carbon_saved > 0
                    ? `-${EcoBuild.formatNumber(p.carbon_saved, 0)} kgCO₂e`
                    : "0 kgCO₂e"
                }</div>
              </div>
            </div>

            <div class="material-chips">${matLabels}</div>

            <div class="project-actions">
              <a href="/studio.html?project=${encodeURIComponent(p.id)}" class="btn btn-primary btn-sm">Open / Edit</a>
              <button type="button" class="btn btn-secondary btn-sm btn-inspect" data-id="${esc(p.id)}">Results</button>
              <button type="button" class="btn btn-secondary btn-sm btn-rename" data-id="${esc(p.id)}">Rename</button>
              <button type="button" class="btn btn-danger btn-sm btn-delete" data-id="${esc(p.id)}">Delete</button>
            </div>
          </article>
        `;
      })
      .join("");

    container.querySelectorAll(".btn-inspect").forEach((btn) => {
      btn.addEventListener("click", () => openInspectDialog(btn.dataset.id));
    });
    container.querySelectorAll(".btn-rename").forEach((btn) => {
      btn.addEventListener("click", () => openRenameDialog(btn.dataset.id));
    });
    container.querySelectorAll(".btn-delete").forEach((btn) => {
      btn.addEventListener("click", () => openDeleteDialog(btn.dataset.id));
    });
  }

  function openInspectDialog(id) {
    const p = allProjects.find((item) => item.id === id);
    if (!p) return;
    $("inspect-title").textContent = `${p.name} — Saved Analysis`;
    const geom = p.analysis?.geometry || {};
    const thermal = p.analysis?.thermal || {};
    const waste = p.analysis?.waste || {};
    const alts = p.optimisation?.alternatives || [];

    const altHtml = alts.length
      ? `
        <h3 style="margin:0.85rem 0 0.45rem; font-size:0.9rem;">Saved Pareto Alternatives</h3>
        <div style="display:grid; gap:0.5rem;">
          ${alts
            .map(
              (a) => `
              <div class="detail-box">
                <strong>${esc(a.label)}</strong> (${a.summary.length}m × ${a.summary.width}m) —
                Cost: <strong class="tabular">${EcoBuild.formatINR(a.objectives.cost)}</strong> ·
                Carbon: <strong class="tabular">${EcoBuild.formatNumber(a.objectives.carbon_kgco2e, 0)} kgCO₂e</strong> ·
                Q: <strong class="tabular">${EcoBuild.formatNumber(a.objectives.thermal_w, 0)} W</strong>
              </div>
            `
            )
            .join("")}
        </div>
      `
      : `<p style="font-size:0.82rem; color:var(--text-muted);">No Pareto optimisation run saved with this project yet.</p>`;

    $("inspect-body").innerHTML = `
      <div class="detail-grid tabular">
        <div class="detail-box">
          <div class="detail-box-label">Total Floor Area</div>
          <div class="detail-box-val">${EcoBuild.formatNumber(geom.floor_area_m2, 1)} m²</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">Estimated Cost</div>
          <div class="detail-box-val">${EcoBuild.formatINR(p.estimated_cost)}</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">Embodied Carbon</div>
          <div class="detail-box-val">${EcoBuild.formatNumber(p.current_carbon, 0)} kgCO₂e</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">Waste Cost</div>
          <div class="detail-box-val">${EcoBuild.formatINR(waste.waste_cost)}</div>
        </div>
        <div class="detail-box">
          <div class="detail-box-label">Thermal Conduction</div>
          <div class="detail-box-val">${EcoBuild.formatNumber(thermal.q_conduction_w, 0)} W</div>
        </div>
      </div>
      ${altHtml}
    `;
    $("inspect-open-link").href = `/studio.html?project=${encodeURIComponent(p.id)}`;
    $("inspect-dialog").showModal();
  }

  function openRenameDialog(id) {
    const p = allProjects.find((item) => item.id === id);
    if (!p) return;
    renameTargetId = id;
    $("rename-input").value = p.name;
    $("rename-dialog").showModal();
  }

  function openDeleteDialog(id) {
    const p = allProjects.find((item) => item.id === id);
    if (!p) return;
    deleteTargetId = id;
    $("delete-project-name").textContent = p.name;
    $("delete-dialog").showModal();
  }

  async function loadProjects() {
    try {
      const data = await EcoBuild.apiFetch("/api/projects");
      allProjects = data.projects || [];
      $("projects-count-label").textContent =
        `${data.summary.project_count} saved project${data.summary.project_count === 1 ? "" : "s"} · ` +
        `${EcoBuild.formatNumber(data.summary.total_carbon_saved_kgco2e, 0)} kgCO₂e cumulative savings`;
      renderList();
    } catch (err) {
      $("projects-grid").innerHTML = `
        <div class="alert-banner is-error" style="grid-column: 1 / -1;">
          Failed to load projects: ${esc(err.message)}
        </div>
      `;
    }
  }

  function bindEvents() {
    $("project-search-input").addEventListener("input", renderList);

    $("rename-confirm-btn").addEventListener("click", async () => {
      const nextName = $("rename-input").value.trim();
      if (!nextName || !renameTargetId) return;
      try {
        await EcoBuild.apiFetch(`/api/projects/${encodeURIComponent(renameTargetId)}`, {
          method: "PATCH",
          body: JSON.stringify({ name: nextName }),
        });
        $("rename-dialog").close();
        EcoBuild.showToast("Project renamed");
        await loadProjects();
      } catch (err) {
        EcoBuild.showToast(err.message);
      }
    });

    $("delete-confirm-btn").addEventListener("click", async () => {
      if (!deleteTargetId) return;
      try {
        await EcoBuild.apiFetch(`/api/projects/${encodeURIComponent(deleteTargetId)}`, {
          method: "DELETE",
        });
        $("delete-dialog").close();
        EcoBuild.showToast("Project deleted");
        await loadProjects();
      } catch (err) {
        EcoBuild.showToast(err.message);
      }
    });
  }

  async function init() {
    bindEvents();
    await loadProjects();
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", () => {
  ProjectsPage.init();
});
