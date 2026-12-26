/// <reference types="jest" />

const mockUpload = jest.fn();
jest.mock('expo-file-system/legacy', () => ({
  uploadAsync: (...args: unknown[]) => mockUpload(...args),
  FileSystemUploadType: { MULTIPART: 1 },
  FileSystemSessionType: { FOREGROUND: 1 },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/authHeader', () => ({ authHeader: async () => ({ Authorization: 'x' }) }));
jest.mock('@/lib/devHost', () => ({ nestDevBaseUrl: () => 'http://nest' }));

import { saveGarmentToCloset } from '../services/closetApi';

const confirmed = { category: 'tops', subcategory: 'shirt' };
const photoId = 'a'.repeat(64);
const saved = JSON.stringify({ success: true, data: { status: 'saved' } });
const reply = (status: number, body: string) => ({ status, text: async () => body });

describe('saving a piece without sending the photo again', () => {
  const realFetch = global.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    mockUpload.mockReset();
    fetchMock.mockReset();
    mockUpload.mockResolvedValue({ status: 201, body: saved });
    global.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  const save = (id?: string) => saveGarmentToCloset('file://p.jpg', 'me', 'save-1', confirmed, id);

  it('sends only the id', async () => {
    fetchMock.mockResolvedValue(reply(201, saved));
    await save(photoId);
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get('photoId')).toBe(photoId);
    expect(form.get('saveId')).toBe('save-1');
    expect(form.get('file')).toBeNull();
    expect(mockUpload.mock.calls.length).toBe(0);
  });

  it('sends the photo with the same save id when the server forgot it', async () => {
    fetchMock.mockResolvedValue(reply(410, JSON.stringify({ message: 'Send the photo again.' })));
    await save(photoId);
    expect(mockUpload.mock.calls.length).toBe(1);
    expect(mockUpload.mock.calls[0][2].parameters.saveId).toBe('save-1');
  });

  it('does not send the photo after a real refusal', async () => {
    fetchMock.mockResolvedValue(reply(422, JSON.stringify({ message: 'Too dark' })));
    let message = '';
    await save(photoId).catch((error: Error) => {
      message = error.message;
    });
    expect(message).toBe('Too dark');
    expect(mockUpload.mock.calls.length).toBe(0);
  });

  it('works with an older server that gives no id', async () => {
    await save(undefined);
    expect(fetchMock.mock.calls.length).toBe(0);
    expect(mockUpload.mock.calls.length).toBe(1);
  });
});
