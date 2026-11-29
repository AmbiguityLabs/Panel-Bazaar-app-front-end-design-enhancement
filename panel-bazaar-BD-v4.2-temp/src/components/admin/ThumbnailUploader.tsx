import React, { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { inp } from './AdminShared';
import { Image as ImageIcon, Link2, Loader2, Trash2, UploadCloud } from 'lucide-react';

export const THUMBNAIL_BUCKET = 'product-thumbnails';
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

interface ThumbnailUploaderProps {
  value: string;
  onChange: (url: string) => void;
  folder?: 'products' | 'branding';
  aspect?: '16/9' | '1/1';
}

async function optimizeImageIfNeeded(file: File): Promise<{ blob: Blob; ext: string; contentType: string }> {
  const originalExt = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (file.type === 'image/gif' || file.size < 180 * 1024) {
    return { blob: file, ext: originalExt || 'png', contentType: file.type || 'image/png' };
  }

  return new Promise(resolve => {
    const img = new window.Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const maxW = 1280;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ blob: file, ext: originalExt || 'png', contentType: file.type });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        out => {
          if (out && out.size < file.size) {
            resolve({ blob: out, ext: 'webp', contentType: 'image/webp' });
          } else {
            resolve({ blob: file, ext: originalExt || 'png', contentType: file.type });
          }
        },
        'image/webp',
        0.86,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve({ blob: file, ext: originalExt || 'png', contentType: file.type });
    };
    img.src = objUrl;
  });
}

export function ThumbnailUploader({
  value,
  onChange,
  folder = 'products',
  aspect = '16/9',
}: ThumbnailUploaderProps) {
  const { showSuccess, showError } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [storageHint, setStorageHint] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showError('Please choose a valid image file (PNG, JPG, WebP, GIF)');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showError('Image size must be 5 MB or less');
      return;
    }

    setUploading(true);
    setStorageHint(null);
    try {
      const { blob, ext, contentType } = await optimizeImageIfNeeded(file);
      const cleanBase = file.name
        .replace(/\.[^/.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || 'thumb';
      const rand = Math.random().toString(36).slice(2, 8);
      const path = `${folder}/${Date.now()}-${rand}-${cleanBase}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from(THUMBNAIL_BUCKET)
        .upload(path, blob, {
          cacheControl: '31536000',
          upsert: false,
          contentType,
        });

      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from(THUMBNAIL_BUCKET).getPublicUrl(path);
      if (!pub?.publicUrl) throw new Error('Could not resolve public URL');

      onChange(pub.publicUrl);
      showSuccess('Thumbnail uploaded to storage!');
    } catch (err: any) {
      const msg = err?.message || 'Upload failed';
      if (/bucket|not found|policy|row-level security/i.test(msg)) {
        setStorageHint(`Supabase Storage bucket "${THUMBNAIL_BUCKET}" বা admin policy সেটআপ নেই — Storage SQL রান করুন।`);
      }
      showError(msg);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={e => handleFile(e.target.files?.[0])}
        style={{ display: 'none' }}
      />

      <div
        className={`upload-dropzone ${dragging ? 'dragging' : ''}`}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
      >
        {value ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div
              style={{
                position: 'relative',
                width: aspect === '1/1' ? 104 : '100%',
                aspectRatio: aspect,
                borderRadius: 10,
                overflow: 'hidden',
                background: 'var(--bg-2)',
                border: '1px solid var(--line)',
              }}
            >
              <img
                src={value}
                alt="Thumbnail preview"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                referrerPolicy="no-referrer"
              />
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="btn-ghost"
                style={{ flex: 1, padding: '0.45rem 0.7rem', fontSize: '0.72rem' }}
              >
                {uploading ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <UploadCloud size={13} />}
                {uploading ? 'Uploading…' : 'Replace from Device'}
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="btn-ghost"
                style={{ padding: '0.45rem 0.65rem', fontSize: '0.72rem', color: '#ef4444', borderColor: 'rgba(239,68,68,0.25)' }}
                title="Remove thumbnail"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              padding: '0.85rem 0.5rem',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.4rem',
              cursor: uploading ? 'wait' : 'pointer',
              color: 'var(--text-dim)',
            }}
          >
            <div style={{ width: 40, height: 40, borderRadius: 11, background: 'var(--accent-s)', border: '1px solid var(--accent-g)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
              {uploading ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <ImageIcon size={18} />}
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text)' }}>
              {uploading ? 'Uploading thumbnail…' : 'ডিভাইস থেকে ছবি আপলোড করুন'}
            </div>
            <div style={{ fontSize: '0.67rem', color: 'var(--text-mute)' }}>
              Click or drag & drop PNG, JPG, WebP, GIF (max 5 MB)
            </div>
          </button>
        )}
      </div>

      {storageHint && (
        <div style={{ padding: '0.55rem 0.75rem', borderRadius: 10, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', fontSize: '0.7rem', color: '#f59e0b' }}>
          {storageHint}
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={() => setShowUrlInput(s => !s)}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem', color: 'var(--text-mute)', fontWeight: 600 }}
        >
          <Link2 size={12} /> {showUrlInput ? 'Hide external URL field' : 'Or paste external image URL'}
        </button>
        {showUrlInput && (
          <input
            style={{ ...inp, marginTop: '0.4rem', fontSize: 13 }}
            type="url"
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder="https://example.com/thumbnail.webp"
          />
        )}
      </div>
    </div>
  );
}
