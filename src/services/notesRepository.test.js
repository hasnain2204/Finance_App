import { beforeEach, describe, expect, it } from 'vitest';
import { createNotesRepository } from './notesRepository';

describe('notesRepository', () => {
  let storage;
  let repository;

  beforeEach(() => {
    storage = window.localStorage;
    storage.clear();
    repository = createNotesRepository(storage);
  });

  it('creates, updates, and deletes notes on the device', () => {
    const note = {
      id: 'note-1',
      title: 'Idea',
      body: 'Save for later',
      pinned: false,
      archived: false,
      updatedAt: '2026-11-21T00:00:00.000Z'
    };

    repository.save(note);
    expect(repository.list()).toEqual([note]);
    repository.save({ ...note, title: 'Updated idea' });
    expect(repository.list()).toEqual([{ ...note, title: 'Updated idea' }]);

    repository.delete(note.id);
    expect(repository.list()).toEqual([]);
  });

  it('reports invalid stored note data instead of hiding it', () => {
    storage.setItem('pws-notes', '{invalid');
    expect(() => repository.list()).toThrow('Its stored data is invalid.');
  });

  it('backs up and clears local notes, history, and templates without touching security settings', () => {
    repository.save({
      id: 'note-backup',
      title: 'Private note',
      body: 'Saved only on this device',
      updatedAt: new Date().toISOString()
    });
    repository.saveTemplate({ id: 'template-backup', name: 'Template' });
    storage.setItem('pws-note-revisions', JSON.stringify([{
      id: 'revision-backup',
      noteId: 'note-backup',
      title: 'Earlier',
      body: 'Previous content',
      createdAt: new Date().toISOString()
    }]));
    storage.setItem('pws-security-settings', '{"appLockEnabled":true}');

    expect(repository.exportBackupData()).toMatchObject({
      notes: [{ id: 'note-backup', title: 'Private note' }],
      noteRevisions: [{ id: 'revision-backup', noteId: 'note-backup' }],
      noteTemplates: [{ id: 'template-backup', name: 'Template' }]
    });

    repository.clearAllLocalData();

    expect(repository.exportBackupData()).toEqual({
      notes: [],
      noteRevisions: [],
      noteTemplates: []
    });
    expect(storage.getItem('pws-security-settings')).toBe('{"appLockEnabled":true}');
  });

  it('restores a validated Notes backup and rejects incomplete backup data', () => {
    const data = {
      notes: [{
        id: 'note-restored',
        title: 'Restored',
        body: 'Backup content',
        updatedAt: new Date().toISOString()
      }],
      noteRevisions: [],
      noteTemplates: [{ id: 'template-restored', name: 'Restored template' }]
    };

    repository.replaceBackupData(data);
    expect(repository.exportBackupData()).toEqual(data);
    expect(() => repository.replaceBackupData({ notes: [], noteRevisions: [] }))
      .toThrow(/incomplete or invalid/i);
  });

  it('moves deleted notes to recoverable trash and restores them', () => {
    repository.save({
      id: 'note-trash',
      title: 'Recover me',
      body: 'Still needed',
      updatedAt: new Date().toISOString()
    });

    repository.delete('note-trash');
    expect(repository.list()).toEqual([]);
    expect(repository.listTrash().map((note) => note.id)).toEqual(['note-trash']);
    expect(repository.restore('note-trash')).toMatchObject({ id: 'note-trash', deletedAt: null });
    expect(repository.list().map((note) => note.id)).toEqual(['note-trash']);
  });

  it('captures periodic note revisions', () => {
    repository.save({
      id: 'note-history',
      title: 'First title',
      body: 'First version',
      updatedAt: new Date(Date.now() - 61_000).toISOString()
    });
    repository.save({
      id: 'note-history',
      title: 'Second title',
      body: 'Second version',
      updatedAt: new Date().toISOString()
    });

    expect(repository.listRevisions('note-history')).toHaveLength(1);
    expect(repository.listRevisions('note-history')[0]).toMatchObject({
      title: 'First title',
      body: 'First version'
    });
  });

  it('purges trash after the 30-day recovery period', () => {
    repository.save({
      id: 'expired-note',
      title: 'Expired',
      body: 'Remove after retention',
      updatedAt: new Date().toISOString(),
      deletedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString()
    });

    expect(repository.listTrash()).toEqual([]);
    expect(repository.list()).toEqual([]);
  });

  it('caps revision history per note rather than across all notes combined', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

      repository.save({ id: 'note-b', title: 'B0', body: 'B0', updatedAt: new Date().toISOString() });
      vi.advanceTimersByTime(70_000);
      repository.save({ id: 'note-b', title: 'B1', body: 'B1', updatedAt: new Date().toISOString() });

      repository.save({ id: 'note-a', title: 'A0', body: 'A0', updatedAt: new Date().toISOString() });
      for (let i = 1; i <= 32; i += 1) {
        vi.advanceTimersByTime(70_000);
        repository.save({ id: 'note-a', title: `A${i}`, body: `A${i}`, updatedAt: new Date().toISOString() });
      }

      vi.advanceTimersByTime(70_000);
      repository.save({ id: 'note-b', title: 'B2', body: 'B2', updatedAt: new Date().toISOString() });

      expect(repository.listRevisions('note-a')).toHaveLength(30);
      expect(repository.listRevisions('note-b')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
