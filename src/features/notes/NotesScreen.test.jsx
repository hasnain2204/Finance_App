import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NotesScreen } from './NotesScreen';

function createRepository(initialNotes = []) {
  const notes = [...initialNotes];
  return {
    list: vi.fn(() => [...notes]),
    listTrash: vi.fn(() => []),
    listTemplates: vi.fn(() => []),
    listRevisions: vi.fn(() => []),
    saveTemplate: vi.fn(),
    save: vi.fn((note) => {
      const index = notes.findIndex((item) => item.id === note.id);
      if (index < 0) notes.unshift(note);
      else notes[index] = note;
      return note;
    }),
    delete: vi.fn((id) => {
      const index = notes.findIndex((item) => item.id === id);
      if (index >= 0) notes[index] = { ...notes[index], deletedAt: new Date().toISOString() };
    }),
    restore: vi.fn((id) => {
      const note = notes.find((item) => item.id === id);
      if (!note) return null;
      const restored = { ...note, deletedAt: null };
      notes[notes.indexOf(note)] = restored;
      return restored;
    })
  };
}

describe('NotesScreen', () => {
  it('creates a note, opens it, and saves edits', async () => {
    const repository = createRepository();
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    await waitFor(() => expect(repository.list).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Create note' }));
    fireEvent.change(screen.getByLabelText('Note title'), { target: { value: 'Shopping' } });
    await screen.findByRole('toolbar', { name: 'Note formatting' }, { timeout: 10000 });
    fireEvent.click(screen.getByRole('button', { name: 'Checklist' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));

    expect(repository.save).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Back to notes' }));
    expect(screen.getByRole('button', { name: 'Open Shopping' })).toBeTruthy();
  });

  it('searches and opens saved notes', async () => {
    const repository = createRepository([{
      id: 'note-1',
      title: 'Trip plan',
      body: 'Book train',
      pinned: false,
      archived: false,
      createdAt: '2026-11-21T00:00:00.000Z',
      updatedAt: '2026-11-21T00:00:00.000Z'
    }]);
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Open Trip plan' })).toBeTruthy());
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes' }), { target: { value: 'train' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open Trip plan' }));
    await waitFor(() => expect(screen.getByRole('toolbar', { name: 'Note formatting' })).toBeTruthy(), { timeout: 5000 });
  });

  it('reorders notes by drag and drop and saves their new order', async () => {
    const repository = createRepository([
      {
        id: 'newer-note',
        title: 'Newer note',
        body: '',
        pinned: false,
        archived: false,
        updatedAt: '2026-11-22T00:00:00.000Z'
      },
      {
        id: 'older-note',
        title: 'Older note',
        body: '',
        pinned: false,
        archived: false,
        updatedAt: '2026-11-21T00:00:00.000Z'
      }
    ]);
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    const notesRegion = await screen.findByRole('region', { name: 'Your notes' });
    const [newerCard, olderCard] = notesRegion.querySelectorAll('.note-card');
    fireEvent.dragStart(olderCard);
    fireEvent.dragOver(newerCard);
    fireEvent.drop(newerCard);

    expect(notesRegion.querySelector('.note-card button.note-card-open').getAttribute('aria-label')).toBe('Open Older note');
    expect(repository.save).toHaveBeenCalledWith(expect.objectContaining({
      id: 'older-note',
      sortOrder: 0
    }));
  });

  it('rejects unsupported attachment types with a visible error', async () => {
    const repository = createRepository([{
      id: 'note-attachment',
      title: 'Receipts',
      body: '',
      pinned: false,
      archived: false,
      createdAt: '2026-11-21T00:00:00.000Z',
      updatedAt: '2026-11-21T00:00:00.000Z'
    }]);
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open Receipts' }));
    fireEvent.change(screen.getByLabelText('Choose note attachments'), {
      target: { files: [new File(['data'], 'malware.exe', { type: 'application/x-msdownload' })] }
    });

    expect((await screen.findByRole('alert')).textContent).toContain('not a supported image, audio recording, or PDF');
  });

  it('limits note previews to 60 words and opens a color picker on each card', async () => {
    const body = Array.from({ length: 65 }, (_, index) => `word${index}`).join(' ');
    const repository = createRepository([{
      id: 'note-long',
      title: 'Long note',
      body,
      pinned: false,
      archived: false,
      color: 'default',
      createdAt: '2026-11-21T00:00:00.000Z',
      updatedAt: '2026-11-21T00:00:00.000Z'
    }]);
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    const preview = await screen.findByText(/word59/);
    expect(preview.textContent.replace('…', '').split(/\s+/)).toHaveLength(60);
    fireEvent.click(screen.getByRole('button', { name: 'Change color for Long note' }));
    fireEvent.click(screen.getByRole('button', { name: 'blue note color' }));
    expect(repository.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'note-long', color: 'blue' }));
  });

  it('adds color-coded labels without an emoji field and offers only text or PDF download', async () => {
    const repository = createRepository([{
      id: 'note-label',
      title: 'Labels',
      body: '',
      tags: [],
      pinned: false,
      archived: false,
      createdAt: '2026-11-21T00:00:00.000Z',
      updatedAt: '2026-11-21T00:00:00.000Z'
    }]);
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open Labels' }));
    expect(screen.queryByLabelText('Note cover emoji')).toBeNull();
    expect(screen.queryByText('Saved on this device')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Download note' }));
    expect(screen.getByRole('dialog', { name: 'Download note' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Text (.txt)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'PDF (.pdf)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Markdown' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Manage note labels' }));
    fireEvent.click(screen.getByRole('button', { name: 'blue label color' }));
    fireEvent.change(screen.getByLabelText('New label name'), { target: { value: 'Travel' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(repository.save).toHaveBeenLastCalledWith(expect.objectContaining({
      id: 'note-label',
      tags: ['Travel'],
      tagColors: { Travel: 'blue' }
    }));
  });

  it('saves a sketch when returning to the note', async () => {
    const repository = createRepository([{
      id: 'note-sketch',
      title: 'Sketch note',
      body: '',
      pinned: false,
      archived: false,
      createdAt: '2026-11-21T00:00:00.000Z',
      updatedAt: '2026-11-21T00:00:00.000Z'
    }]);
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,sketch');
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open Sketch note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sketch' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Blue pen' }, { timeout: 5000 }));
    expect(screen.getByRole('button', { name: 'Blue pen' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByRole('slider', { name: 'Pen size' }), { target: { value: '10' } });
    expect(screen.getByRole('slider', { name: 'Pen size' }).value).toBe('10');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to note and save sketch' }));

    await waitFor(() => expect(repository.save).toHaveBeenLastCalledWith(expect.objectContaining({
      id: 'note-sketch',
      attachments: [expect.objectContaining({ type: 'image/png', data: 'data:image/png;base64,sketch' })]
    })));
    toDataURL.mockRestore();
  });

  it('allows opening and restoring a note from Trash', async () => {
    const trashed = {
      id: 'note-trashed',
      title: 'Deleted Note',
      body: 'Recoverable body',
      pinned: false,
      archived: false,
      createdAt: '2026-11-21T00:00:00.000Z',
      updatedAt: '2026-11-21T00:00:00.000Z',
      deletedAt: '2026-11-22T00:00:00.000Z'
    };
    const repository = {
      ...createRepository([]),
      listTrash: vi.fn(() => [trashed]),
      restore: vi.fn(() => ({ ...trashed, deletedAt: null }))
    };
    render(<NotesScreen onBack={vi.fn()} repository={repository} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Trash' }));
    fireEvent.click(screen.getByRole('button', { name: 'View Deleted Note' }));
    expect(await screen.findByDisplayValue('Deleted Note')).toBeTruthy();
    expect(screen.getByText('Recoverable body')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Restore note' }));
    expect(repository.restore).toHaveBeenCalledWith('note-trashed');
  });
});
