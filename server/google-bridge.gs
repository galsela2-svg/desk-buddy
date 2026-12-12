// Desk buddy <-> Google bridge (Google Apps Script, free, runs in YOUR Google account).
// Lets the buddy add meetings to your Google Calendar, sync tasks with Google Tasks,
// search, delete and move calendar events, read a short summary of unread mail (read-only).
// Setup: see the steps Claude sent. Nothing to edit: the first app that connects sets the secret key.

function doPost(e) {
  let b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return out({ error: 'bad json' }); }
  const P = PropertiesService.getScriptProperties();
  let k = P.getProperty('KEY');
  if (!k) { if (!b.key || String(b.key).length < 16) return out({ error: 'bad key' }); P.setProperty('KEY', String(b.key)); k = String(b.key); }
  if (b.key !== k) return out({ error: 'bad key' });
  try {
    switch (b.op) {
      case 'addEvent': {
        const start = new Date(b.start), end = new Date(b.end || (b.start + 3600e3));
        const ev = CalendarApp.getDefaultCalendar().createEvent(String(b.title || 'פגישה').slice(0, 200), start, end, { description: 'נקבע דרך הבאדי' });
        return out({ ok: 1, id: ev.getId() });
      }
      case 'events': {
        const from = new Date(), to = new Date(Date.now() + (Number(b.hours) || 24) * 3600e3);
        const evs = CalendarApp.getDefaultCalendar().getEvents(from, to).filter(ev => !ev.isAllDayEvent());
        return out({ ok: 1, events: evs.slice(0, 20).map(ev => ({ t: ev.getTitle(), s: +ev.getStartTime(), e: +ev.getEndTime() })) });
      }
      case 'range': {
        // calendar search for questions like "when was my last vacation" / "how many meetings this month"
        const from = new Date(Number(b.from) || Date.now() - 30 * 864e5), to = new Date(Number(b.to) || Date.now() + 30 * 864e5);
        let evs = CalendarApp.getDefaultCalendar().getEvents(from, to);
        if (b.q) { const q = String(b.q).toLowerCase(); evs = evs.filter(ev => ev.getTitle().toLowerCase().includes(q)); }
        return out({ ok: 1, total: evs.length, events: evs.slice(-60).map(ev => ({ id: ev.getId(), t: ev.getTitle(), s: +ev.getStartTime(), e: +ev.getEndTime(), all: ev.isAllDayEvent() ? 1 : 0 })) });
      }
      case 'delEvent': {
        // delete one event, found by its start time + title (or id)
        const ev = findEv(b);
        if (!ev) return out({ error: 'not found' });
        const t = ev.getTitle();
        ev.deleteEvent();
        return out({ ok: 1, t: t });
      }
      case 'moveEvent': {
        // move one event to a new start (keeps its length unless a new end is given)
        const ev = findEv(b);
        if (!ev) return out({ error: 'not found' });
        const len = +ev.getEndTime() - +ev.getStartTime();
        const ns = new Date(Number(b.newStart)), ne = new Date(Number(b.newEnd) || (Number(b.newStart) + len));
        ev.setTime(ns, ne);
        return out({ ok: 1, t: ev.getTitle(), s: +ns, e: +ne });
      }
      case 'mail': {
        // unread / important mail summary (read-only)
        const th = GmailApp.search(String(b.q || 'is:unread newer_than:2d -category:promotions -category:social'), 0, Math.min(Number(b.n) || 12, 25));
        return out({ ok: 1, mail: th.map(t => { const m = t.getMessages().slice(-1)[0]; return { from: m.getFrom().replace(/<.*>/, '').trim(), sub: t.getFirstMessageSubject(), at: +m.getDate(), snip: m.getPlainBody().replace(/\s+/g, ' ').slice(0, 160), imp: t.isImportant() ? 1 : 0 }; }) });
      }
      case 'tasks': {
        const list = listId();
        const items = (Tasks.Tasks.list(list, { showCompleted: false, maxResults: 100 }).items) || [];
        return out({ ok: 1, tasks: items.filter(t => t.title).map(t => ({ id: t.id, t: t.title })) });
      }
      case 'addTask': {
        const t = Tasks.Tasks.insert({ title: String(b.title || '').slice(0, 200) }, listId());
        return out({ ok: 1, id: t.id });
      }
      case 'doneTask': {
        Tasks.Tasks.patch({ status: 'completed' }, listId(), String(b.id));
        return out({ ok: 1 });
      }
      default: return out({ error: 'unknown op' });
    }
  } catch (err) { return out({ error: String(err) }); }
}
function doGet() { return out({ ok: 1, hello: 'buddy bridge' }); }
function findEv(b) {
  const s = Number(b.s);
  if (!s) return null;
  const evs = CalendarApp.getDefaultCalendar().getEvents(new Date(s - 60e3), new Date(s + 60e3));
  const same = evs.filter(ev => Math.abs(+ev.getStartTime() - s) < 60e3);
  return same.find(ev => b.id && ev.getId() === b.id) || same.find(ev => b.t && ev.getTitle() === b.t) || (same.length === 1 ? same[0] : null);
}
function listId() { return Tasks.Tasklists.list().items[0].id; }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
