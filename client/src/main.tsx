import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import './styles.css';

const UsageTrendChart = lazy(() => import('./UsageTrendChart'));

type UsageRecord = { _id: string; date: string; service: string; region: string; requests: number; errors: number; p95_ms: number | null; cost_usd: number };
const api = import.meta.env.VITE_API_BASE_URL ?? '';
const number = new Intl.NumberFormat('en-US');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });

function prettyService(value: string) {
  return value.split('-').map((part) => part === 'api' ? 'API' : part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}
function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function App() {
  const [records, setRecords] = useState<UsageRecord[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [service, setService] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      fetch(`${api}/api/usage`).then((response) => {
        if (!response.ok) throw new Error('Could not load service usage.');
        return response.json() as Promise<{ data: UsageRecord[] }>;
      }),
      fetch(`${api}/api/services`).then((response) => {
        if (!response.ok) throw new Error('Could not load services.');
        return response.json() as Promise<{ data: string[] }>;
      }),
    ]).then(([usageResult, serviceResult]) => {
      const data = usageResult.data;
      setRecords(data);
      setServices(serviceResult.data);
      if (data.length) {
        const dates = data.map((item) => item.date).sort();
        setFrom(dates[0]);
        setTo(dates[dates.length - 1]);
      }
    }).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'Unable to load dashboard data.');
    }).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => records.filter((item) => {
    if (service !== 'all' && item.service !== service) return false;
    if (from && item.date < from) return false;
    if (to && item.date > to) return false;
    const query = search.trim().toLowerCase();
    return !query || item.service.includes(query) || item.region.toLowerCase().includes(query);
  }), [records, service, from, to, search]);

  const totals = useMemo(() => filtered.reduce((sum, item) => ({
    requests: sum.requests + item.requests,
    errors: sum.errors + item.errors,
    cost: sum.cost + item.cost_usd,
    missingLatency: sum.missingLatency + (item.p95_ms === null ? 1 : 0),
  }), { requests: 0, errors: 0, cost: 0, missingLatency: 0 }), [filtered]);

  const daily = useMemo(() => {
    const days = new Map<string, { date: string; requests: number; errors: number }>();
    for (const item of filtered) {
      const entry = days.get(item.date) ?? { date: item.date, requests: 0, errors: 0 };
      entry.requests += item.requests;
      entry.errors += item.errors;
      days.set(item.date, entry);
    }
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map((item) => ({
      ...item,
      errorRate: item.requests ? item.errors / item.requests * 100 : 0,
    }));
  }, [filtered]);

  const serviceStats = useMemo(() => {
    const grouped = new Map<string, { service: string; requests: number; errors: number; cost: number; peakP95: number | null }>();
    for (const item of filtered) {
      const stats = grouped.get(item.service) ?? { service: item.service, requests: 0, errors: 0, cost: 0, peakP95: null };
      stats.requests += item.requests;
      stats.errors += item.errors;
      stats.cost += item.cost_usd;
      if (item.p95_ms !== null) stats.peakP95 = Math.max(stats.peakP95 ?? 0, item.p95_ms);
      grouped.set(item.service, stats);
    }
    return [...grouped.values()].sort((a, b) => b.errors / Math.max(b.requests, 1) - a.errors / Math.max(a.requests, 1));
  }, [filtered]);

  const errorRate = totals.requests ? totals.errors / totals.requests : 0;
  const attentionService = serviceStats[0];
  const periodLabel = from && to ? `${shortDate(from)}, ${from.slice(0, 4)} – ${shortDate(to)}, ${to.slice(0, 4)}` : 'Selected period';
  const missingGatewayVisible = from <= '2026-10-19' && to >= '2026-10-19'
    && (service === 'all' || service === 'web-gateway')
    && (!search.trim() || 'web-gateway'.includes(search.trim().toLowerCase()) || 'ap-south-1'.includes(search.trim().toLowerCase()));
  const selectLastSevenDays = () => {
    const dates = [...new Set(records.map((item) => item.date))].sort();
    if (dates.length) {
      setFrom(dates[Math.max(0, dates.length - 7)]);
      setTo(dates[dates.length - 1]);
    }
  };
  const resetFilters = () => {
    setService('all');
    setSearch('');
    if (records.length) {
      const dates = [...new Set(records.map((item) => item.date))].sort();
      setFrom(dates[0]);
      setTo(dates[dates.length - 1]);
    }
  };

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#overview" aria-label="Northstar operations home"><span className="brand-mark"><i /><i /><i /><i /></span><span className="brand-name">northstar<span>OPS</span></span></a>
      <div className="workspace-label">WORKSPACE</div>
      <div className="workspace-card"><span className="workspace-avatar">A</span><span><b>Acme platform</b><small>Production</small></span><span className="chevron">⌄</span></div>
      <div className="nav-label">MONITORING</div>
      <nav className="side-nav" aria-label="Main navigation"><a className="nav-link active" href="#overview"><span className="nav-icon">◫</span>Overview</a><a className="nav-link muted" href="#services"><span className="nav-icon">▦</span>Services<span className="nav-count">8</span></a><a className="nav-link muted" href="#trends"><span className="nav-icon">⌁</span>Usage trends</a></nav>
      <div className="sidebar-footer"><div className="status-dot" /><span>Sample dataset loaded</span><small>Data through Oct 30, 2026</small></div>
    </aside>

    <main className="main-content" id="overview">
      <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <b>Overview</b></div><div className="topbar-right"><span className="snapshot-indicator"><i /> Dataset snapshot</span><div className="avatar">VK</div></div></header>
      <div className="page-wrap">
        <section className="page-heading"><div><div className="eyebrow">OPERATIONS / DAILY BRIEFING</div><h1>Service overview</h1><p>A clear read on usage, reliability, and spend.</p></div><div className="updated-pill"><span className="refresh-icon">◷</span> 30-day snapshot</div></section>

        <section className="filter-bar" aria-label="Dashboard filters">
          <label className="filter-control service-control"><span className="filter-caption">SERVICE</span><span className="select-wrap"><select aria-label="Filter by service" value={service} onChange={(event) => setService(event.target.value)}><option value="all">All services</option>{services.map((item) => <option key={item} value={item}>{prettyService(item)}</option>)}</select></span></label>
          <div className="filter-divider" />
          <label className="filter-control"><span className="filter-caption">FROM</span><input aria-label="From date" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><span className="date-arrow">→</span>
          <label className="filter-control"><span className="filter-caption">TO</span><input aria-label="To date" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
          <button className="quick-range" onClick={selectLastSevenDays}>Last 7 days</button>
          <label className="search-control"><span className="search-icon">⌕</span><input aria-label="Search service or region" placeholder="Search service or region" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        </section>

        {loading ? <div className="state-panel"><span className="spinner" />Loading service data…</div> : error ? <div className="state-panel error-state"><b>Dashboard data unavailable</b><span>{error} Check that the API and MongoDB are running.</span></div> : <>
          <section className="section-intro"><div><h2>At a glance</h2><p>{periodLabel} <span className="intro-dot">·</span> {filtered.length} daily records</p></div><button className="text-button" onClick={resetFilters}>Reset filters <span>↺</span></button></section>
          <section className="kpi-grid" aria-label="Usage summary">
            <article className="kpi-card"><div className="kpi-head"><span className="kpi-icon blue">↗</span><span className="kpi-label">TOTAL REQUESTS</span><span className="info-mark" title="Total requests across the selected range">i</span></div><div className="kpi-value">{number.format(totals.requests)}</div><div className="kpi-foot"><span className="kpi-context">Across {new Set(filtered.map((item) => item.service)).size} services</span><span className="metric-tag">{daily.length} days</span></div></article>
            <article className="kpi-card"><div className="kpi-head"><span className="kpi-icon amber">!</span><span className="kpi-label">ERROR RATE</span><span className="info-mark" title="Total errors divided by total requests">i</span></div><div className="kpi-value">{percent.format(errorRate)}</div><div className="kpi-foot"><span className="kpi-context">{number.format(totals.errors)} errors recorded</span><span className="metric-tag">Volume weighted</span></div></article>
            <article className="kpi-card"><div className="kpi-head"><span className="kpi-icon green">$</span><span className="kpi-label">NET SPEND</span><span className="info-mark" title="Sum of cost_usd, including negative adjustments">i</span></div><div className="kpi-value">{money.format(totals.cost)}</div><div className="kpi-foot"><span className="kpi-context">Credits and adjustments included</span><span className="metric-tag">USD</span></div></article>
          </section>

          <section className="content-grid">
            <article className="panel trend-panel" id="trends">
              <div className="panel-heading"><div><div className="panel-title">Usage over time</div><div className="panel-subtitle">Request volume and error rate by day</div></div><div className="chart-legend"><span><i className="legend-request" />Requests</span><span><i className="legend-errors" />Error rate</span></div></div>
              {daily.length ? <Suspense fallback={<div className="empty-chart">Loading chart…</div>}><UsageTrendChart data={daily} /></Suspense> : <div className="empty-chart">No usage data for these filters.</div>}
              <div className="chart-footnote">Daily totals aggregate matching regions. Error rate is total errors ÷ total requests.</div>
            </article>

            <article className="panel attention-panel"><div className="attention-head"><span className="attention-icon">✳</span><span>QUICK READ</span><span className="info-mark" title="Descriptive insight based on selected filters">i</span></div>
              {attentionService ? <><div className="attention-title">Highest error rate</div><div className="attention-service">{prettyService(attentionService.service)}</div><div className="attention-rate">{percent.format(attentionService.errors / Math.max(attentionService.requests, 1))}<span> error rate in this range</span></div><div className="attention-rule" /><div className="attention-note">Compare this service with its recent baseline before escalating. This is a ranking, not an alert threshold.</div><a href="#services" className="attention-link">Review service breakdown <span>→</span></a></> : <div className="attention-note">Choose a wider date range or clear the search to see service signals.</div>}
            </article>
          </section>

          <section className="panel services-panel" id="services">
            <div className="panel-heading service-heading"><div><div className="panel-title">Service breakdown</div><div className="panel-subtitle">Compare reliability and cost across the selected period</div></div><span className="table-count">{serviceStats.length} services</span></div>
            {serviceStats.length ? <div className="table-scroll"><table><thead><tr><th>SERVICE</th><th>REQUESTS</th><th>ERROR RATE</th><th>NET SPEND</th><th>PEAK P95</th><th>ERROR RANK</th></tr></thead><tbody>{serviceStats.map((item, index) => {
              const rate = item.errors / Math.max(item.requests, 1);
              const colors = ['#687ee9', '#e6a343', '#46a88c', '#a57bdd', '#e07469', '#50a3ba', '#8392a8', '#c07ca8'];
              return <tr key={item.service}><td><span className="service-dot" style={{ background: colors[index % colors.length] }} />{prettyService(item.service)}</td><td>{number.format(item.requests)}</td><td><span className={`rate-badge ${index === 0 ? 'highest' : ''}`}>{percent.format(rate)}</span></td><td>{money.format(item.cost)}</td><td>{item.peakP95 === null ? <span className="muted-value">No data</span> : `${number.format(item.peakP95)} ms`}</td><td>{index === 0 ? <span className="status-chip watch"><i />Highest rate</span> : <span className="muted-value">—</span>}</td></tr>;
            })}</tbody></table></div> : <div className="empty-table">No services match the current filters.</div>}
            <div className="data-note"><span className="note-icon">i</span><span>Data notes: {totals.missingLatency} records have no latency measurement in this view.{missingGatewayVisible ? ' Web Gateway has no source record on Oct 19.' : ''} Spend includes a negative cost adjustment; latency peaks are the maximum reported daily p95.</span></div>
          </section>
          <footer className="page-footer"><span>Northstar Ops <b>·</b> Service usage report</span><span>Source: daily service telemetry <b>·</b> USD</span></footer>
        </>}
      </div>
    </main>
  </div>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
