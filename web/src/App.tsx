import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { PartyItem, PartyRsvpStatus } from '../../src/lib/partyTypes';
import { api, type WebParty as Party, type WebEditorDraft } from './api';
import { includePendingItem, partyMapLinks } from './editorDraft';
import Account from './Account';
import { isPartyPast } from './partyLifecycle';
import { emptyLocationDetails, partyLocationText, partyLocationMapAddress } from './partyLocation';
import { AppearanceControls, AppearancePoster, AppearanceThumbnail } from './PartyAppearance';
import { normalizeAppearance } from './appearance';
import { preparePartyPhoto, storeDraftPhoto, loadDraftPhoto, removeDraftPhoto } from './draftMedia';
import './styles.css';
import './hostExperience.css';
type Session = Awaited<ReturnType<typeof api.getSession>>;
type Lists = {
    hosting: Party[];
    joined: Party[];
};
const emptyLists: Lists = { hosting: [], joined: [] };
const message = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Please try again.';
const statusLabel = { yes: 'Going', maybe: 'Maybe', no: 'Not going' };
const dateLabel = (date?: string) => {
    if (!date)
        return 'Date to be decided';
    const parsed = new Date(date.length === 10 ? `${date}T12:00:00` : date);
    return Number.isNaN(parsed.getTime()) ? date : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', weekday: 'short', ...(date.length > 10 ? { hour: 'numeric', minute: '2-digit' } as const : {}) }).format(parsed);
};
const dateInput = (value?: string) => {
    if (!value)
        return '';
    if (value.length === 10)
        return `${value}T12:00`;
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
        return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
};
function InvitationPoster({ party, preview = false, host = false, photoUrl }: {
    party: Partial<Party>;
    preview?: boolean;
    host?: boolean;
    photoUrl?: string;
}) {
    return <AppearancePoster party={party} preview={preview} host={host} photoUrl={photoUrl || api.partyPhotoUrl(normalizeAppearance(party.appearance).image?.id)}/>;
}
function Icon({ name, size = 20 }: {
    name: string;
    size?: number;
}) {
    const paths: Record<string, ReactNode> = {
        external: <><path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/></>, search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>, chevron: <path d="m6 9 6 6 6-6"/>, copy: <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V3H3v12h5"/></>, plus: <path d="M12 5v14M5 12h14"/>, arrow: <path d="m9 5 7 7-7 7M4 12h12"/>,
        calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/></>,
        pin: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
        people: <><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5v2"/></>,
        grid: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
        check: <path d="m5 12 4 4L19 6"/>, share: <><path d="M12 16V3m-5 5 5-5 5 5M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/></>,
        back: <path d="m12 5-7 7 7 7M5 12h15"/>, sparkle: <><path d="m12 3 2.8 6.2L21 12l-6.2 2.8L12 21l-2.8-6.2L3 12l6.2-2.8Z"/></>,
    };
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.sparkle}</svg>;
}
function Notice({ children, kind = 'info' }: {
    children: ReactNode;
    kind?: string;
}) { return <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>; }
export default function App() {
    const [path, setPath] = useState(location.pathname + location.search);
    const [session, setSession] = useState<Session>(null);
    const [lists, setLists] = useState<Lists>(emptyLists);
    const [booting, setBooting] = useState(true);
    const [listError, setListError] = useState('');
    const [toast, setToast] = useState('');
    const [createdPath, setCreatedPath] = useState('');
    const heading = useRef<HTMLElement>(null);
    const navigate = (to: string, justCreated = false) => {
        history.pushState({}, '', to);
        setCreatedPath(justCreated ? to : '');
        setPath(to);
        window.scrollTo(0, 0);
    };
    const refresh = async () => { const current = await api.getSession(); setSession(current); try {
        const next = current ? await api.listParties() : emptyLists;
        setLists(next);
        setListError('');
        if (current && !current.isAnonymous) void api.retryPhotoCleanup().catch(() => {});
        if ((next.hosting.length || next.joined.length) && !sessionStorage.getItem('partyplus.returning-use')) {
            sessionStorage.setItem('partyplus.returning-use', '1');
            void api.track('returning_use');
        }
    }
    catch (e) {
        setListError(message(e));
    } return current; };
    useEffect(() => { const pop = () => { setCreatedPath(''); setPath(location.pathname + location.search); }; window.addEventListener('popstate', pop); refresh().catch(e => setListError(message(e))).finally(() => setBooting(false)); return () => window.removeEventListener('popstate', pop); }, []);
    useEffect(() => { heading.current?.focus(); }, [path]);
    useEffect(() => { if (!toast)
        return; const timer = window.setTimeout(() => setToast(''), 5000); return () => clearTimeout(timer); }, [toast]);
    const partyMatch = path.match(/^\/(?:i|party)\/([^/?]+)/);
    const legacyInvite = /^\/(?:share|_share|__share)(?:\?|$)/.test(path) ? new URLSearchParams(path.split('?')[1]).get('id') || '' : '';
    let partyId = legacyInvite;
    try {
        if (partyMatch)
            partyId = decodeURIComponent(partyMatch[1]);
    }
    catch {
        partyId = '';
    }
    const isInvitation = Boolean(legacyInvite || path.startsWith('/i/'));
    const editing = !isInvitation && new URLSearchParams(path.split('?')[1]).get('edit') === '1';
    const creating = path.split('?')[0] === '/create';
    const account = path.split('?')[0] === '/account';
    const infoPage = ['support', 'privacy', 'terms'].includes(path.slice(1).split('?')[0]) ? path.slice(1).split('?')[0] : '';
    const known = partyId || creating || account || infoPage || path.split('?')[0] === '/';
    const Link = ({ to, children, className = '' }: {
        to: string;
        children: ReactNode;
        className?: string;
    }) => <a href={to} className={className} aria-current={(to === '/' ? path === '/' : path.startsWith(to)) ? 'page' : undefined} onClick={e => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        navigate(to);
    } }}>{children}</a>;
    return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header"><div className="header-inner">
      <Link to="/" className="brand"><img className="brand-icon" src="/assets/brand/partyplus-icon.png" alt="" width="56" height="56" decoding="async"/><span className="brand-copy"><span className="brand-word">PartyPlus</span><span className="brand-caption">Party planning, made simple</span></span></Link>
      <nav className="primary-nav" aria-label="Main navigation"><Link to="/" className={`nav-link ${!account && !creating && !partyId && !infoPage ? 'active' : ''}`}><Icon name="grid" size={18}/><span>My parties</span></Link>{((session && !session.isAnonymous) || path.split('?')[0] !== '/') && <Link to="/create" className={`nav-link ${creating ? 'active' : ''}`}><Icon name="plus" size={19}/><span>Create a party</span></Link>}</nav>
      <div className="header-account">{api.config.environment !== 'production' && <span className="environment-tag">{api.config.environment}</span>}<Link to="/account" className={`account-nav ${account ? 'active' : ''}`}><span className="avatar">{session?.email?.slice(0, 1).toUpperCase() || <Icon name="people" size={18}/>}</span><span>{session && !session.isAnonymous ? 'Account' : 'Sign in'}</span><Icon name="arrow" size={16}/></Link></div>
    </div></header>
    <div className="main-wrap">
      <main id="main" ref={heading} tabIndex={-1}>
        {booting ? <Loading /> : infoPage ? <InfoPage page={infoPage} navigate={navigate}/> : account ? <Account session={session} refresh={refresh} navigate={navigate} notify={setToast}/> : creating ? <Editor session={session} navigate={navigate} onSaved={refresh} notify={setToast}/> : partyId ? <PartyPage key={partyId + (isInvitation ? ':invite' : editing ? ':edit' : '')} id={partyId} justCreated={createdPath === path} session={session} refresh={refresh} joined={lists.joined.some(p => p.id === partyId)} navigate={navigate} notify={setToast} editing={editing} isInvitation={isInvitation}/> : !known ? <div className="empty panel"><h1>This page wandered off.</h1><p>Your next gathering is still waiting.</p><Link to="/" className="button primary">Back to my parties</Link></div> : <Dashboard lists={lists} error={listError} retry={() => refresh().catch(e => setListError(message(e)))} navigate={navigate} session={session}/>}
      </main>
      <footer className="site-footer"><div><span className="footer-wordmark"><img src="/assets/brand/partyplus-icon.png" alt="" width="34" height="34" loading="lazy" decoding="async"/>PartyPlus</span><p>Anyone with the invitation link can view party details.<br />Works in your browser. No app download.</p></div><div className="footer-right"><span className="footer-motto">Party planning, made simple</span><nav aria-label="Information"><Link to="/support">Support</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></nav></div></footer>
    </div>
    {toast && <div className="toast" role="status"><span className="toast-check"><Icon name="check"/></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}>×</button></div>}
  </div>;
}
function Loading() { return <div className="loading panel" role="status"><span className="loader"/><h2>Loading PartyPlus…</h2></div>; }
function Dashboard({ lists, error, retry, navigate, session }: {
    lists: Lists;
    error: string;
    retry: () => void;
    navigate: (p: string) => void;
    session: Session;
}) {
    const [tab, setTab] = useState<'hosting' | 'joined'>(lists.hosting.length === 0 && lists.joined.length > 0 ? 'joined' : 'hosting');
    const [query, setQuery] = useState('');
    const [pastView, setPastView] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const retryRef = useRef(retry);
    const foregroundRefresh = useRef(false);
    retryRef.current = retry;
    useEffect(() => {
        const updateClock = () => setNow(Date.now());
        const onForeground = () => {
            if (document.visibilityState !== 'visible') return;
            updateClock();
            if (foregroundRefresh.current) return;
            foregroundRefresh.current = true;
            void Promise.resolve().then(() => retryRef.current()).catch(() => {}).finally(() => { foregroundRefresh.current = false; });
        };
        const clock = window.setInterval(updateClock, 15_000);
        window.addEventListener('focus', onForeground);
        document.addEventListener('visibilitychange', onForeground);
        return () => { window.clearInterval(clock); window.removeEventListener('focus', onForeground); document.removeEventListener('visibilitychange', onForeground); };
    }, []);
    useEffect(() => {
        const nextBoundary = Math.min(...[...lists.hosting, ...lists.joined].map(party => Date.parse(party.date || '')).filter(date => Number.isFinite(date) && date >= now));
        if (!Number.isFinite(nextBoundary)) return;
        const delay = Math.max(1, nextBoundary - Date.now() + 1);
        if (delay > 2_147_483_647) return;
        const boundary = window.setTimeout(() => setNow(Date.now()), delay);
        return () => window.clearTimeout(boundary);
    }, [lists, now]);
    const showView = (past: boolean) => { setPastView(past); requestAnimationFrame(() => { const heading = document.getElementById('party-view-heading'); heading?.focus(); heading?.scrollIntoView({ behavior: 'auto', block: 'start' }); }); };
    const isPast = (party: Party) => isPartyPast(party.date, now);
    const savedTime = (party: Party) => { const time = Date.parse(party.date || ''); return Number.isFinite(time) ? time : Infinity; };
    const sortParties = (a: Party, b: Party) => savedTime(a) - savedTime(b);
    const parties = lists[tab].filter(party => `${party.title} ${partyLocationText(party)}`.toLowerCase().includes(query.trim().toLowerCase()));
    const upcoming = parties.filter(party => !isPast(party)).sort(sortParties);
    const past = parties.filter(isPast).sort(sortParties).reverse();
    const visibleParties = pastView ? past : upcoming;
    const pastCount = lists[tab].filter(isPast).length;
    const hostingCount = lists.hosting.filter(party => isPast(party) === pastView).length;
    const joinedCount = lists.joined.filter(party => isPast(party) === pastView).length;
    const showWelcome = (!session || session.isAnonymous) && lists.hosting.length === 0 && lists.joined.length === 0;
    return <div className="party-dashboard">
      {pastView && <button className="back-link past-view-back" onClick={() => showView(false)}><Icon name="back" size={17}/>Back to upcoming parties</button>}
      <section className="dashboard-intro">
        <h1 id="party-view-heading" tabIndex={-1}>{pastView ? 'Past parties' : 'My parties'}</h1>
        <button className="button primary new-party-button" onClick={() => navigate('/create')}><Icon name="plus"/>Create party</button>
      </section>
      {showWelcome ? <div className="dashboard-sign-in">
        <p>Already have an account?</p>
        <button className="button outline" onClick={() => navigate('/account')}>Sign in to find your parties</button>
        {error && <Notice kind="error">{error} <button className="text-button" onClick={retry}>Try again</button></Notice>}
      </div> : <section className="parties-section" aria-label="Your saved parties">
        <div className="list-toolbar">
          <div className="tabs" role="group" aria-label="Party lists">
            <button aria-pressed={tab === 'hosting'} className={tab === 'hosting' ? 'selected' : ''} onClick={() => setTab('hosting')}>Hosting <span>{hostingCount}</span></button>
            <button aria-pressed={tab === 'joined'} className={tab === 'joined' ? 'selected' : ''} onClick={() => setTab('joined')}>Joined <span>{joinedCount}</span></button>
          </div>
          <div className="party-list-tools">
            {!pastView && <button className="button outline past-parties-button" onClick={() => showView(true)}>Past parties<span>{pastCount}</span></button>}
            {lists[tab].length > 2 && <label className="party-search"><Icon name="search" size={18}/><span className="sr-only">Find a party</span><input type="search" placeholder="Find a party" value={query} onChange={e => setQuery(e.target.value)}/></label>}
          </div>
        </div>
        {error && <Notice kind="error">{error} <button className="text-button" onClick={retry}>Try again</button></Notice>}
        {session?.isAnonymous && tab === 'joined' && lists.joined.length > 0 && <Notice>These parties are saved in this browser. Verify your email to find them on another device. <button className="text-button" onClick={() => navigate('/account')}>Verify email</button></Notice>}
        <div id="party-list">
          {visibleParties.length > 0 && <>
            <div className="list-section-label"><h2>{pastView ? 'Past' : 'Upcoming'}</h2><span>{visibleParties.length} {visibleParties.length === 1 ? 'party' : 'parties'}</span></div>
            <div className="party-card-list">
              {visibleParties.map((party, index) => <article className="party-card" key={party.id}>
                <PartyArtwork party={party}/>
                <div className="party-card-body">
                  {!pastView && !query.trim() && index === 0 && party.date && <span className="party-card-next">Next up</span>}
                  <h3>{party.title}</h3>
                  <div className="party-card-facts">
                    <span><Icon name="calendar" size={17}/>{dateLabel(party.date)}</span>
                    {party.theme && <span>Theme: {party.theme}</span>}
                    {partyLocationText(party) && <span><Icon name="pin" size={17}/>{partyLocationText(party)}</span>}
                  </div>
                  <div className="party-card-status">
                    {tab === 'joined' && party.ownRsvp && <span>{statusLabel[party.ownRsvp.status]}</span>}
                    {party.items.length > 0 && <span>{party.items.filter(item => item.claimedBy || item.claimedByUserId).length} of {party.items.length} claimed</span>}
                    {party.cloudStatus && party.cloudStatus !== 'committed' && <span className="pending-tag">Needs sync</span>}
                  </div>
                  <div className="party-card-actions">
                    <a className="button outline" href={partyPath(party.id)} onClick={event => {
                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        navigate(partyPath(party.id));
                    }}>Open party<Icon name="arrow" size={17}/></a>
                    {party.canEdit === true && !pastView && (!party.cloudStatus || party.cloudStatus === 'committed') && <InvitationShare party={party}/>}
                  </div>
                </div>
              </article>)}
            </div>
          </>}
          {!visibleParties.length && !error && <div className="empty panel party-empty">
            <Icon name="calendar" size={32}/>
            <h2>{query ? 'No matching parties' : pastView ? 'No past parties yet' : tab === 'hosting' ? 'No upcoming parties to host' : 'No upcoming joined parties'}</h2>
            <p>{query ? 'Try another party name or location.' : pastView ? 'Parties move here after their date and time pass.' : tab === 'hosting' ? 'Create a party to plan the details and share an invite.' : 'Open an invitation and RSVP or save the party to find it here.'}</p>
            {query ? <button className="button outline" onClick={() => setQuery('')}>Clear search</button> : null}
          </div>}
        </div>
      </section>}
    </div>;
}

const partyPath = (id: string) => '/party/' + encodeURIComponent(id);

function PartyArtwork({ party }: { party: Party }) {
    return <AppearanceThumbnail appearance={party.appearance} photoUrl={api.partyPhotoUrl(normalizeAppearance(party.appearance).image?.id)}/>;
}

function InvitationShare({ party, disabled = false }: { party: Party; disabled?: boolean }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [feedback, setFeedback] = useState('');
    const [busy, setBusy] = useState(false);
    const url = location.origin + '/i/' + encodeURIComponent(party.id);
    const shareText = `You're invited to ${party.title}! ${url}`;
    const open = () => {
        setFeedback('');
        dialog.current?.showModal();
    };
    const share = async (method: 'copy' | 'device') => {
        setBusy(true);
        setFeedback('');
        try {
            if (method === 'device') {
                await navigator.share({ title: party.title, url });
                void api.track('invitation_share_sheet_opened');
            } else {
                await navigator.clipboard.writeText(url);
                void api.track('invitation_link_copied');
                setFeedback('Link copied. Paste it into your message.');
            }
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) {
                setFeedback(method === 'copy' ? 'Select the invitation link below to copy it manually.' : 'Choose an option below or copy the link.');
            }
        } finally {
            setBusy(false);
        }
    };
    return <>
      <button type="button" className="button primary" disabled={disabled} onClick={open} aria-haspopup="dialog">Share invite<Icon name="share" size={18}/></button>
      <dialog className="invite-dialog" ref={dialog} aria-label="Share invite">
        <div className="invite-dialog-heading"><h2>Share invite</h2><form method="dialog"><button className="text-button" autoFocus>Close</button></form></div>
        <p>Anyone with the link can open the invitation in their browser.</p>
        <div className="invite-dialog-actions">
          {typeof navigator.share === 'function' && <button className="button primary" disabled={busy} onClick={() => void share('device')}>Choose from my apps<Icon name="share" size={18}/></button>}
          <button className="button outline" disabled={busy} onClick={() => void share('copy')}>Copy link<Icon name="copy" size={18}/></button>
        </div>
        <div className="invite-dialog-outlets">
          <a href={`sms:?body=${encodeURIComponent(shareText)}`}>Text message</a>
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a href={`mailto:?subject=${encodeURIComponent(party.title)}&body=${encodeURIComponent(shareText)}`}>Email</a>
        </div>
        <p>For Messenger or another app, use your device’s share options or paste the copied link.</p>
        <label>Invitation link<input value={url} readOnly onFocus={event => event.currentTarget.select()}/></label>
        {feedback && <p className="invite-dialog-feedback" role="status">{feedback}</p>}
      </dialog>
    </>;
}

function Editor({ session, navigate, onSaved, original, notify }: {
    session: Session;
    navigate: (p: string, justCreated?: boolean) => void;
    onSaved: () => Promise<unknown>;
    original?: Party;
    notify: (text: string) => void;
}) {
    const [draft, setDraft] = useState<WebEditorDraft>(() => {
        const stored = api.loadDraft();
        if (original)
            return stored?.id === original.id && stored.revision === original.revision ? stored : { ...original, items: [...original.items] };
        return stored && !stored.revision && !stored.canEdit ? stored : { id: crypto.randomUUID(), title: '', date: '', location: '', locationDetails: emptyLocationDetails(), notes: '', theme: '', items: [], createdAt: new Date().toISOString() };
    });
    const [previewOpen, setPreviewOpen] = useState(() => window.matchMedia('(min-width: 980px)').matches);
    const draftRef = useRef(draft);
    const itemInput = useRef<HTMLInputElement>(null);
    const [addedItem, setAddedItem] = useState<Pick<PartyItem, 'id' | 'name'>>();
    const itemNotice = useRef<HTMLDivElement>(null);
    const itemCount = draft.items?.length ?? 0;
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [photoBusy, setPhotoBusy] = useState(false);
    const [photoError, setPhotoError] = useState('');
    const [photoPreview, setPhotoPreview] = useState<string>();
    const photoSelection = useRef(0);
    const photoId = normalizeAppearance(draft.appearance).image?.id;
    useEffect(() => {
        let active = true; let objectUrl: string | undefined;
        setPhotoPreview(undefined);
        if (draft.id && photoId) void loadDraftPhoto(draft.id, photoId).then(blob => {
            if (blob && active) { objectUrl = URL.createObjectURL(blob); setPhotoPreview(objectUrl); }
        }).catch(() => { if (active) setPhotoError('This browser could not recover the photo draft. Choose the photo again if its preview is missing.'); });
        return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
    }, [draft.id, photoId]);
    useEffect(() => { api.storeDraft(draft); }, [draft]);
    useEffect(() => {
        if (!addedItem) return;
        const viewport = window.visualViewport;
        const updatePosition = () => {
            itemNotice.current?.style.setProperty('--visible-top', `${viewport?.offsetTop ?? 0}px`);
        };
        updatePosition();
        viewport?.addEventListener('resize', updatePosition);
        viewport?.addEventListener('scroll', updatePosition);
        const timer = window.setTimeout(() => setAddedItem(undefined), 2000);
        return () => {
            window.clearTimeout(timer);
            viewport?.removeEventListener('resize', updatePosition);
            viewport?.removeEventListener('scroll', updatePosition);
        };
    }, [addedItem]);
    const changeDraft = (build: (current: WebEditorDraft) => WebEditorDraft) => { const next = build(draftRef.current); api.storeDraft(next); draftRef.current = next; setDraft(next); return next; };
    const update = (field: keyof WebEditorDraft, value: unknown) => changeDraft(d => ({ ...d, [field]: value, ...(field === 'pendingItemName' && value && !d.pendingItemId ? { pendingItemId: crypto.randomUUID() } : {}) }));
    const addItem = () => {
        const name = draftRef.current.pendingItemName?.trim();
        if (!name) return;
        const id = draftRef.current.pendingItemId || crypto.randomUUID();
        changeDraft(d => includePendingItem(d, () => id));
        setAddedItem({ id, name });
        itemInput.current?.focus();
    };
    const removeItem = (item: PartyItem) => changeDraft(d => ({ ...d, items: d.items?.filter(i => i.id !== item.id), removedItemIds: original?.items.some(i => i.id === item.id) ? [...(d.removedItemIds || []), item.id] : d.removedItemIds }));
    const selectPhoto = async (file: File) => {
        const selection = ++photoSelection.current; setPhotoBusy(true); setPhotoError('');
        try {
            const blob = await preparePartyPhoto(file);
            if (selection !== photoSelection.current) return;
            const imageId = crypto.randomUUID(); const partyId = draftRef.current.id!;
            await storeDraftPhoto(partyId, imageId, blob);
            const previousId = normalizeAppearance(draftRef.current.appearance).image?.id;
            changeDraft(d => ({ ...d, appearance: { ...normalizeAppearance(d.appearance), layout: 'photo', image: { id: imageId, positionX: 50, positionY: 50, zoom: 1 } } }));
            setPreviewOpen(true);
            if (previousId && previousId !== original?.appearance?.image?.id) void removeDraftPhoto(partyId, previousId).catch(() => {});
        } catch (e) { if (selection === photoSelection.current) setPhotoError(message(e)); }
        finally { if (selection === photoSelection.current) setPhotoBusy(false); }
    };
    const removePhoto = () => {
        const oldId = normalizeAppearance(draftRef.current.appearance).image?.id;
        changeDraft(d => ({ ...d, appearance: { ...normalizeAppearance(d.appearance), image: undefined, ...(d.appearance?.layout === 'photo' ? { layout: 'illustrated' as const } : {}) } }));
        setPhotoError('');
        if (oldId && draft.id) void removeDraftPhoto(draft.id, oldId).catch(() => {});
    };
    const changePreviewImage = () => {
        const hasPhoto = !!normalizeAppearance(draftRef.current.appearance).image;
        const target = document.getElementById(hasPhoto ? 'party-image-controls' : 'party-appearance-settings');
        target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        target?.querySelector<HTMLButtonElement>(hasPhoto ? '[data-appearance-replace]' : '[data-appearance-upload]')?.focus({ preventScroll: true });
    };
    const completeSave = (saved: Party) => {
        const imageId = normalizeAppearance(saved.appearance).image?.id;
        api.clearDraft();
        if (imageId) void removeDraftPhoto(saved.id, imageId).catch(() => {});
        void api.finalizePartyPhotos(saved.id, imageId, normalizeAppearance(original?.appearance).image?.id).catch(() => {});
        navigate(partyPath(saved.id), !original);
        void onSaved().catch(() => {});
        if (original) notify('Changes saved.');
    };
    const submit = async (e: FormEvent) => { e.preventDefault(); setError(''); if (photoBusy) { setError('Wait for your photo to finish preparing before saving.'); return; }
        const prepared = changeDraft(d => ({
            ...includePendingItem(d, () => crypto.randomUUID()),
            pendingItemName: '',
            pendingItemQty: '',
            pendingItemId: undefined,
        }));
        if (!session || session.isAnonymous) {
            navigate('/account?next=' + encodeURIComponent(original ? `/party/${original.id}?edit=1` : '/create'));
            return;
        }
        setBusy(true);
        try {
        const now = new Date().toISOString();
        const { pendingItemName, pendingItemQty, pendingItemId, ...fields } = prepared;
        const imageId = normalizeAppearance(fields.appearance).image?.id;
        if (imageId && imageId !== normalizeAppearance(original?.appearance).image?.id) {
            const localPhoto = await loadDraftPhoto(fields.id!, imageId);
            if (!localPhoto) throw Error('This photo draft is no longer in your browser. Choose the photo again or remove it before saving. Your other details are preserved.');
            await api.uploadPartyPhoto(fields.id!, imageId, localPhoto);
        }
        const saved = await api.saveParty({ ...fields, id: fields.id || crypto.randomUUID(), title: fields.title!.trim(), items: fields.items || [], createdAt: fields.createdAt || now, updatedAt: now } as Party);
        completeSave(saved);
    }
    catch (e) {
        setError(message(e));
    }
    finally {
        setBusy(false);
    } };
    return <><button className="back-link" onClick={() => navigate(original ? `/party/${original.id}` : '/')}><Icon name="back" size={17}/>{original ? 'Back to party' : 'My parties'}</button><div className="page-heading"><h1>Save the details for your party</h1></div>

    <form onSubmit={submit} className="editor-layout">
      <section className="panel form-panel"><div className="form-section-title"><span className="step-number">01</span><h2>Party details</h2></div><label>Party name <span className="required">*</span><input required maxLength={120} placeholder="e.g. Sunday supper at ours" value={draft.title || ''} onChange={e => update('title', e.target.value)}/></label><div className="field-row"><label>Date &amp; time<input type="datetime-local" value={dateInput(draft.date)} onInput={e => update('date', e.currentTarget.value ? new Date(e.currentTarget.value).toISOString() : '')} onChange={e => update('date', e.target.value ? new Date(e.target.value).toISOString() : '')}/></label><label>Party theme<input maxLength={80} placeholder="e.g. Taco Sunday" value={draft.theme || ''} onChange={e => update('theme', e.target.value)}/></label></div>{(!session || session.isAnonymous) && <p className="editor-sign-in-note">Start now. You’ll need to sign in to save your party.</p>}</section>
      <section className="panel form-panel"><div className="form-section-title"><span className="step-number">02</span><h2>Party location</h2></div>{!draft.locationDetails && partyLocationText(draft) ? <div className="legacy-location"><p className="info-label">Saved location</p><p>{partyLocationText(draft)}</p><p className="muted">This saved location stays unchanged unless you replace it. Its address has not been split into fields.</p><button type="button" className="button outline small" onClick={() => update('locationDetails', emptyLocationDetails())}>Replace saved location</button></div> : <><label>Street address<input autoComplete="street-address" maxLength={300} value={draft.locationDetails?.streetAddress || ''} onChange={e => update('locationDetails', { ...(draft.locationDetails || emptyLocationDetails()), streetAddress: e.target.value })}/></label><div className="field-row"><label>City<input autoComplete="address-level2" maxLength={120} value={draft.locationDetails?.city || ''} onChange={e => update('locationDetails', { ...(draft.locationDetails || emptyLocationDetails()), city: e.target.value })}/></label><label>ZIP code<input autoComplete="postal-code" maxLength={20} value={draft.locationDetails?.zipCode || ''} onChange={e => update('locationDetails', { ...(draft.locationDetails || emptyLocationDetails()), zipCode: e.target.value })}/></label></div></>}<label>A note for your guests<textarea rows={4} maxLength={4000} placeholder="e.g. Lunch is outside. Bring a chair." value={draft.notes || ''} onChange={e => update('notes', e.target.value)}/></label></section>
      <section className="panel form-panel"><div className="form-section-title"><span className="step-number">03</span><h2>Add Party items or Gift ideas</h2></div><p className="muted">Give guests a few ideas for what to bring. Guests can add their own items and you can add more later.</p><p className="item-entry-count">{itemCount} {itemCount === 1 ? 'item' : 'items'} on list</p>
      <div role="status" aria-atomic="true" ref={itemNotice} className={addedItem ? 'toast item-added-toast' : 'sr-only'}>
        {addedItem && <span key={addedItem.id} className="item-added-message"><Icon name="check" size={19}/>Added: {addedItem.name}</span>}
      </div><div className="add-item-row" onKeyDown={event => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
            event.preventDefault();
            addItem();
        }
      }}>
        <label className="grow">Item<input ref={itemInput} enterKeyHint="done" autoComplete="off" value={draft.pendingItemName || ''} maxLength={120} placeholder="A big green salad" onChange={event => update('pendingItemName', event.target.value)}/></label>
        <label className="quantity-field">How much to bring? (optional)<input enterKeyHint="done" autoComplete="off" value={draft.pendingItemQty || ''} maxLength={60} placeholder="e.g. 2 bags or serves 10" onChange={event => update('pendingItemQty', event.target.value)}/></label>
        <button type="button" className="button secondary add-item-button" onClick={addItem} disabled={!draft.pendingItemName?.trim()}><Icon name="plus"/><span>Add item</span></button>
      </div>{draft.pendingItemName?.trim() && <p className="pending-item-note"><Icon name="check" size={16}/>This item is ready to add. Save your party to include it, or select Add item to keep building your list.</p>}<ul className="edit-items">{draft.items?.map(item => <li key={item.id}><span><strong>{item.name}</strong>{item.qty && <small>{item.qty}</small>}{item.claimedBy && <small>Being brought by {item.claimedBy}</small>}</span>{item.claimedBy || item.claimedByUserId ? <span className="badge subtle">CLAIMED</span> : <button type="button" className="remove-button" aria-label={`Remove ${item.name}`} onClick={() => removeItem(item)}>Remove</button>}</li>)}</ul></section>
      <section id="party-appearance-settings" className="panel form-panel appearance-panel"><div className="form-section-title"><span className="step-number">04</span><h2>Party appearance</h2><span className="badge subtle">OPTIONAL</span></div><p className="muted">{draft.appearance?.layout === 'photo' && photoId ? 'Frame the photo for your invitation.' : 'Choose a design or upload your own image.'}</p><AppearanceControls value={draft.appearance} onChange={appearance => { update('appearance', appearance); setPreviewOpen(true); }} photoUrl={photoPreview || api.partyPhotoUrl(photoId)} onPhotoSelected={file => { void selectPhoto(file); }} onPhotoRemoved={removePhoto} uploadBusy={photoBusy || busy} uploadError={photoError} onPreview={() => {
          setPreviewOpen(true);
          requestAnimationFrame(() => {
              const preview = document.getElementById('invitation-preview-heading');
              preview?.scrollIntoView({ block: 'start' });
              preview?.focus({ preventScroll: true });
          });
      }}/></section>
      <aside className="editor-preview"><div className="preview-heading"><div className="preview-title-row"><h2 id="invitation-preview-heading" tabIndex={-1}>Invitation preview</h2><button type="button" className="preview-change-image" onClick={changePreviewImage}>Change image<Icon name="arrow" size={16}/></button></div><p className="preview-save-note">Preview only. Changes apply after you save.</p><button type="button" className="preview-toggle" aria-expanded={previewOpen} aria-controls="live-invitation-preview" onClick={() => setPreviewOpen(value => !value)}><span>{previewOpen ? 'Hide preview' : 'Show preview'}</span><Icon name="chevron" size={18}/></button></div>{previewOpen && <div id="live-invitation-preview"><InvitationPoster party={draft} preview photoUrl={photoPreview}/><div className="preview-receipt"><span><Icon name="calendar" size={17}/>{dateLabel(draft.date)}</span><span><Icon name="pin" size={17}/>{partyLocationText(draft) || 'Your place goes here'}</span><span><Icon name="check" size={17}/>{(draft.items?.length || 0) + (draft.pendingItemName?.trim() ? 1 : 0)} things to bring</span></div><p className="preview-fineprint">{original ? 'Guests see this design and image after you click Save changes.' : 'Your design and image are applied when you save the party.'}</p></div>}</aside>
      <div className="editor-save">
      {error && <Notice kind="error">{error}</Notice>}{draft.id && api.hasPending(draft.id) && <Notice kind="warning">Your change is saved in this browser and still needs confirmation. <button className="text-button" type="button" disabled={busy} onClick={async () => { setBusy(true); setError(''); try {
        const latest = await api.retry(draft.id!);
        if (!latest?.canEdit) throw Error('The saved party could not be reloaded. Your draft is preserved.');
        completeSave(latest);
    }
    catch (e) {
        setError(message(e));
    }
    finally {
        setBusy(false);
    } }}>Retry saved change</button></Notice>}<div className="form-actions"><span>{original ? 'Changes are shared with your guests.' : 'Save your party now and invite people whenever you’re ready.'}</span><button className="button primary" type="submit" disabled={busy || photoBusy || !draft.title?.trim()}>{busy ? 'Saving…' : photoBusy ? 'Preparing photo…' : original ? 'Save changes' : 'Save party'}<Icon name="arrow" size={17}/></button></div></div>
    </form>
  </>;
}
function PartyPage({ id, justCreated, session, refresh, joined, navigate, notify, editing, isInvitation }: {
    id: string;
    justCreated: boolean;
    session: Session;
    refresh: () => Promise<Session>;
    joined: boolean;
    navigate: (p: string) => void;
    notify: (s: string) => void;
    editing: boolean;
    isInvitation: boolean;
}) {
    const [party, setParty] = useState<Party | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');
    const [didJoin, setDidJoin] = useState(joined);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const deleteButton = useRef<HTMLButtonElement>(null);
    const deleteHeading = useRef<HTMLHeadingElement>(null);
    const [name, setName] = useState('');
    const [status, setStatus] = useState<PartyRsvpStatus>('yes');
    const [count, setCount] = useState(1);
    const [suggestion, setSuggestion] = useState('');
    const [rsvpSaved, setRsvpSaved] = useState(false);
    const mine = party?.ownRsvp ?? party?.rsvps?.find(r => r.id === session?.id);
    const load = async () => { setLoading(true); setError(''); try {
        const p = await api.readParty(id);
        setParty(p);
        if (p?.isJoined)
            setDidJoin(true);
        const me = p?.ownRsvp ?? p?.rsvps?.find(r => r.id === session?.id);
        if (me) {
            setName(me.name);
            setStatus(me.status);
            setCount(me.attendeeCount);
            setRsvpSaved(true);
        }
    }
    catch (e) {
        setError(message(e));
    }
    finally {
        setLoading(false);
    } };
    useEffect(() => { void load(); if (isInvitation)
        void api.track('invitation_opened', id).catch(() => { }); }, [id]);
    const refreshParty = async () => { const latest = await api.readParty(id); setParty(latest); };
    useEffect(() => { const onVisible = () => { if (document.visibilityState === 'visible')
        void refreshParty().catch(() => { }); }; document.addEventListener('visibilitychange', onVisible); return () => document.removeEventListener('visibilitychange', onVisible); }, [id]);
    const act = async (key: string, fn: () => Promise<void>) => { setError(''); setBusy(key); try {
        await fn();
    }
    catch (e) {
        if (!(e instanceof DOMException && e.name === 'AbortError'))
            setError(message(e));
    }
    finally {
        setBusy('');
    } };
    if (loading)
        return <Loading />;
    if (!party)
        return <div className="empty panel"><span className="empty-icon"><Icon name="calendar" size={28}/></span><h1>{error ? 'We couldn’t open this party.' : 'This party isn’t available.'}</h1><p>{error || 'The invitation may have expired or the host may have removed it. Check the link with your host.'}</p><button className="button primary" onClick={load}>Try again</button><button className="text-button" onClick={() => navigate('/')}>My parties</button></div>;
    if (editing && party.canEdit)
        return <Editor original={party} session={session} navigate={navigate} notify={notify} onSaved={refresh}/>;
    const maps = partyMapLinks(partyLocationMapAddress(party));
    const host = party.canEdit === true;
    const managing = host && !isInvitation;
    const visibleRsvps = host && isInvitation ? [] : party.rsvps;
    const yes = (party.rsvps || []).filter(r => r.status === 'yes');
    const going = party.totals?.attending ?? yes.reduce((n, r) => n + (r.attendeeCount || 1), 0);
    const claimed = party.items.filter(i => i.claimedBy || i.claimedByUserId).length;
    const pending = api.hasPending(id) || (party.cloudStatus && party.cloudStatus !== 'committed');
    const address = partyLocationText(party);
    const directions = maps && <a className="directions-link" href={maps.directions} target="_blank" rel="noopener noreferrer">Get directions<Icon name="arrow" size={16}/></a>;
    const editParty = () => navigate(partyPath(id) + '?edit=1');
    return <div className="party-details">
      <div className="party-toolbar">
        <button className="back-link" onClick={() => navigate('/')}><Icon name="back" size={17}/>Back to My Parties</button>
        <button className="text-button" disabled={!!busy} onClick={() => act('refresh', async () => { await refreshParty(); await refresh(); notify('Party details refreshed.'); })}>{busy === 'refresh' ? 'Refreshing…' : 'Refresh party'}</button>
      </div>
      {managing ? <>
        {justCreated && <div className="party-created" role="status"><Icon name="check" size={22}/><div><strong>Party saved.</strong><span>You can find it under My Parties → Hosting.</span></div></div>}
        <section className="host-overview">
          <PartyArtwork party={party}/>
          <div className="host-overview-body">
            <h1>{party.title}</h1>
            <div className="party-card-facts">
              <span><Icon name="calendar" size={18}/>{dateLabel(party.date)}</span>
              {party.theme && <span>Theme: {party.theme}</span>}
              {maps ? <a className="location-link" href={maps.map} target="_blank" rel="noopener noreferrer"><Icon name="pin" size={18}/>{address}<Icon name="external" size={15}/></a> : <span>{address || 'Location to be decided'}</span>}
              {directions}
            </div>
            {party.notes?.trim() && <p className="host-note">{party.notes}</p>}
            <div className="host-overview-actions">
              <InvitationShare party={party} disabled={!!busy || !!pending}/>
              <button className="button outline" disabled={!!busy} onClick={editParty}>Edit party</button>
            </div>
          </div>
        </section>
        <details className="host-invitation-preview">
          <summary>Preview invitation</summary>
          <InvitationPoster party={party} preview/>
        </details>
      </> : <section className="event-presentation">
        <InvitationPoster party={party}/>
        <div className="event-information">
          <div className="event-when"><span className="info-label">WHEN</span><span><Icon name="calendar"/>{dateLabel(party.date)}</span></div>
          <div className="event-where"><span className="info-label">WHERE</span>{maps ? <a href={maps.map} target="_blank" rel="noopener noreferrer" className="location-link"><Icon name="pin"/><span>{address}</span><Icon name="external" size={17}/></a> : <span><Icon name="pin"/>Location to be decided</span>}{directions}</div>
        </div>
        <div className="event-actionbar"><div>
          {host
            ? <button className="button primary" onClick={() => navigate(partyPath(id))}>Manage party<Icon name="arrow" size={18}/></button>
            : <button className="button primary" onClick={() => { document.getElementById('party-rsvp')?.scrollIntoView({ block: 'start' }); document.querySelector<HTMLInputElement>('#party-rsvp input')?.focus({ preventScroll: true }); }}>RSVP<Icon name="arrow" size={18}/></button>}
          <InvitationShare party={party} disabled={!!busy}/>
        </div></div>
      </section>}
    {error && <Notice kind="error">{error}</Notice>}{pending && <Notice kind="warning">{party.cloudStatus === 'conflict' ? 'This party changed elsewhere. Reload the latest details before trying again.' : 'These changes need to sync. Keep this page open and retry when your connection is ready.'}<button className="text-button" disabled={!!busy} onClick={() => act('retry', async () => { const p = await api.retry(id); await refresh(); if (p)
        await refreshParty();
    else {
        notify('Party deleted.');
        navigate('/');
    } })}>{busy === 'retry' ? 'Retrying…' : 'Retry sync'}</button><button className="text-button" onClick={load}>Reload party</button></Notice>}
    <div className="party-layout">{!host && <section className="panel rsvp-panel" id="party-rsvp"><h2>{rsvpSaved ? 'Your RSVP' : 'Are you coming?'}</h2><form onSubmit={e => { e.preventDefault(); void act('rsvp', async () => { setParty(await api.rsvp(id, { name: name.trim(), status, attendeeCount: count })); await refresh(); setDidJoin(true); setRsvpSaved(true); notify('Your RSVP is saved.'); }); }}><label>Your name<input autoComplete="name" required maxLength={100} value={name} placeholder="How your host knows you" onChange={e => setName(e.target.value)}/></label><fieldset className="rsvp-options"><legend>Your response</legend>{(['yes', 'maybe', 'no'] as const).map(s => <label key={s} className={status === s ? 'selected' : ''}><input type="radio" name="response" checked={status === s} value={s} onChange={() => setStatus(s)}/><span>{statusLabel[s]}</span></label>)}</fieldset>{status !== 'no' && <label>People in your group, including you<input type="number" min={1} max={100} required value={count} onChange={e => setCount(Number(e.target.value))}/></label>}<button className="button primary full-width" disabled={!!busy}>{busy === 'rsvp' ? 'Saving RSVP…' : rsvpSaved ? 'Update RSVP' : 'Save my RSVP'}<Icon name="check" size={17}/></button><p className="form-fine-print">Your response saves this party to your joined list.</p></form>{!didJoin && <button className="text-button save-party" disabled={!!busy} onClick={() => act('join', async () => { await api.joinParty(id); await refresh(); setDidJoin(true); notify('Party saved to your joined list.'); })}>{busy === 'join' ? 'Saving…' : 'Just save this party for now'}<Icon name="plus" size={16}/></button>}{didJoin && <p className="saved-note"><Icon name="check" size={16}/>Saved to your joined parties</p>}</section>}
      <div className="party-main">
      <section className="panel detail-panel"><div className="section-heading compact"><div><h2>{host ? 'Bring list' : 'Claim an item to bring'}</h2></div><span className="count-chip">{claimed} of {party.items.length} claimed</span></div><p className="muted">{host ? (managing ? 'Use Edit party to add or remove items.' : 'Guests can claim an item after they RSVP.') : mine?.status === 'yes' ? 'Pick something to bring.' : 'RSVP “Going” to claim something from the list.'}</p><div className="bring-list-key"><span>Items</span><span>{party.items.length - claimed} STILL OPEN</span></div><div className="progress-track"><span style={{ width: `${party.items.length ? claimed / party.items.length * 100 : 0}%` }}/></div><ul className="bring-list">{party.items.map(item => { const own = item.isMine ?? Boolean(session?.id && item.claimedByUserId === session.id); const taken = Boolean(item.claimedBy || item.claimedByUserId); return <li key={item.id}><span className={`item-check ${taken ? 'taken' : ''}`}>{taken ? <Icon name="check" size={16}/> : <Icon name="plus" size={16}/>}</span><div className="grow"><strong>{item.name}</strong><span>{[item.qty, item.claimedBy ? (own ? 'You’re bringing this' : `Claimed by ${item.claimedBy}`) : taken ? 'Claimed' : ''].filter(Boolean).join(' · ')}</span></div><button className={`button small ${own ? 'secondary' : 'outline'}`} disabled={!!busy || mine?.status !== 'yes' || (taken && !own)} onClick={() => act(item.id, async () => { setParty(await api.claim(id, item.id, !own)); notify(own ? 'Item released.' : 'You’re on the list. Thanks for pitching in!'); })}>{busy === item.id ? 'Saving…' : own ? 'Release' : taken ? 'Claimed' : 'I’ll bring it'}</button></li>; })}</ul>{!party.items.length && <div className="list-placeholder">No items listed yet. You can suggest something to bring.</div>}
        <form className="suggest-form" onSubmit={e => { e.preventDefault(); if (!suggestion.trim())
        return; void act('suggest', async () => { setParty(await api.suggest(id, suggestion.trim())); setSuggestion(''); await refresh(); setDidJoin(true); notify('Your idea was added to the list.'); }); }}><label htmlFor="suggestion">Suggest an item</label><div className="input-action"><input id="suggestion" placeholder="Suggest something to bring" maxLength={120} value={suggestion} onChange={e => setSuggestion(e.target.value)} required/><button className="button secondary" disabled={!!busy || !suggestion.trim()}>{busy === 'suggest' ? 'Adding…' : 'Add idea'}<Icon name="plus" size={17}/></button></div></form></section>
      <section className="panel detail-panel"><div className="section-heading compact"><div><h2>Who’s coming?</h2></div><span className="count-chip">{going} going</span></div>{!visibleRsvps?.length ? <p className="muted">{managing ? 'No RSVPs yet.' : going > 0 ? `Guest responses are shared with the host. ${going} going.` : 'Guest responses are shared with the host.'}</p> : <ul className="guest-list">{visibleRsvps.map((r, i) => <li key={r.id || `${r.name}-${i}`}><span className={`guest-avatar guest-${i % 3}`}>{r.name?.slice(0, 1).toUpperCase() || '?'}</span><span className="grow"><strong>{r.name || 'Guest'}{r.id === session?.id ? ' (you)' : ''}</strong>{r.attendeeCount > 1 && <small>Group of {r.attendeeCount}</small>}</span><span className={`rsvp-pill ${r.status}`}>{statusLabel[r.status] || 'Responded'}</span></li>)}</ul>}</section>
      </div>
    </div>
    {managing && <div className="host-settings">
      {!confirmDelete ? <button ref={deleteButton} className="button outline manage-delete" onClick={() => {
        setConfirmDelete(true);
        requestAnimationFrame(() => deleteHeading.current?.focus());
      }}>Delete party</button> : <section className="panel party-management" aria-labelledby="delete-party-heading">
        <div className="delete-confirm">
          <h2 id="delete-party-heading" ref={deleteHeading} tabIndex={-1}>Delete this party?</h2><p>This removes the party and its invitation for everyone.</p>
          <div><button className="button danger small" disabled={!!busy} onClick={() => act('delete', async () => { await api.deleteParty(id); await refresh(); notify('Party deleted.'); navigate('/'); })}>{busy === 'delete' ? 'Deleting…' : 'Yes, delete'}</button>
          <button className="text-button" disabled={!!busy} onClick={() => {
            setConfirmDelete(false);
            requestAnimationFrame(() => deleteButton.current?.focus());
          }}>Keep party</button></div>
        </div>
      </section>}
    </div>}
    </div>;
}
function InfoPage({ page, navigate }: {
    page: string;
    navigate: (p: string) => void;
}) {
    const title = page === 'support' ? 'A little help, right here.' : page === 'privacy' ? 'Your plans. Your people.' : 'A few things to know.';
    return <><button className="back-link" onClick={() => navigate('/')}><Icon name="back" size={17}/>My parties</button><div className="page-heading"><span className="eyebrow">{page.toUpperCase()}</span><h1>{title}</h1></div><article className="panel info-panel">{page === 'support' ? <>
    <h2>Need a hand?</h2><p>Email <a href="mailto:clogherlabs@gmail.com">clogherlabs@gmail.com</a> with what happened and the party invitation link, if relevant. Never send your sign-in code.</p>
    <h3>Finding a party from the earlier app</h3><p>Existing party records are preserved. Open your original invitation link to view the party. Older app device IDs do not prove account ownership. If you need host access restored, contact support for a review; restoration is not automatic.</p>
    <h3>A change is waiting to sync</h3><p>Keep this browser’s saved data, reconnect, and use “Retry sync” on your party. Your saved change is retried with the same operation so an uncertain connection does not create duplicate actions.</p>
    <h3>Keeping access to your responses</h3><p>Guests can respond without an account. Verify a new email in the same browser to keep those responses with you. Before leaving a guest session or clearing browser data, save your invitation links and verify your email.</p>
    <h3>Signing in</h3><p>Use the most recent code sent to your email. If it expires, request another from the sign-in page. If your email already belongs to an account, use the existing-account option and read the guest-access notice before continuing.</p>
  </> : page === 'privacy' ? <>
    <h2>Party information</h2><p>PartyPlus uses party details, RSVP names and responses, group sizes, and item contributions to help hosts and guests coordinate gatherings. Avoid including information you would not want the invited group to see.</p>
    <h3>Invitation links</h3><p>Anyone with an invitation link can open the party. Treat the link like an invitation: share it with people you intend to invite. Hosts can review guest responses. Guest views may show fewer details.</p>
    <h3>Accounts and this browser</h3><p>Email verification supports host accounts and access to saved parties. Anonymous guest sessions, party drafts, and changes awaiting confirmation can be stored in this browser. Clearing browser data or signing out of a guest session can affect your ability to update earlier responses.</p>
    <h3>Product events</h3><p>PartyPlus records basic usage events, such as opening invitations and copying links, to understand whether the service works. A copied invitation or an opened share sheet does not confirm that an invitation was delivered.</p>
    <h3>Questions or data requests</h3><p>Contact <a href="mailto:clogherlabs@gmail.com">clogherlabs@gmail.com</a> for questions about privacy or your information.</p>
  </> : <>
    <h2>Using PartyPlus</h2><p>PartyPlus helps people plan gatherings, share invitations, respond, and coordinate things to bring. Hosts are responsible for the details they share and for organizing their gatherings.</p>
    <h3>Share thoughtfully</h3><p>Share invitation links with the people you want to invite. Use accurate details, respect other guests, and only contribute content you have permission to share. Do not use the service for unlawful or abusive activity.</p>
    <h3>Save confirmation</h3><p>A change waiting to sync is not yet confirmed by the service. Check the saved response or retry status before relying on an update. Availability may be interrupted, so contact your host directly about urgent changes.</p>
    <h3>Questions</h3><p>Contact <a href="mailto:clogherlabs@gmail.com">clogherlabs@gmail.com</a> for help with the service, your account, or party access.</p>
  </>}</article></>;
}
