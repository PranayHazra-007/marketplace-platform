import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Avatar } from '@/components/common/Avatar';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth';
import type { AdminUser } from '@/modules/admin/auth/types';
import { emptyProfile, prepareAvatar, profileSchema, type ProfileFields } from './profile';
import { useProfile } from './use-profile';

export default function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  return user && <ProfileEditor key={user.email} user={user} />;
}

function ProfileEditor({ user }: { user: AdminUser }) {
  const { profile, save } = useProfile(user.email);
  const initial = profile ?? { ...emptyProfile, name: user.name };
  const [avatar, setAvatar] = useState(initial.avatar);
  const [imageError, setImageError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [preparing, setPreparing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFields>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: initial.name,
      phone: initial.phone,
      bio: initial.bio,
      statusMessage: initial.statusMessage,
    },
  });
  const name = watch('name');
  const dirty = isDirty || avatar !== initial.avatar;

  async function choosePhoto(file?: File) {
    if (!file) return;
    setPreparing(true);
    setImageError('');
    try {
      setAvatar(await prepareAvatar(file));
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Unable to prepare this image.');
    } finally {
      setPreparing(false);
    }
  }

  function submit(fields: ProfileFields) {
    if (!dirty || preparing) return;
    setSaveError('');
    try {
      save(user.email, { ...fields, avatar });
      reset(fields);
      toast.success('Profile saved');
    } catch {
      setSaveError('Your changes could not be saved in this browser.');
    }
  }

  return (
    <div className="profile-page">
      <PageHeader title="My profile" description="Manage your photo and personal information." />
      <form className="profile-grid" onSubmit={handleSubmit(submit)} noValidate>
        <section className="surface profile-photo-card" aria-labelledby="profile-photo-title">
          <h2 id="profile-photo-title">Profile photo</h2>
          <Avatar name={name} src={avatar} className="profile-photo" />
          <div className="profile-identity">
            <strong>{name.trim() || user.name}</strong>
            <span>{user.email}</span>
          </div>
          <div className="profile-photo-actions">
            <input
              ref={input}
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Select profile photo"
              onChange={(event) => {
                void choosePhoto(event.currentTarget.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
            <Button variant="outline" disabled={preparing} onClick={() => input.current?.click()}>
              <Camera /> {preparing ? 'Preparing…' : avatar ? 'Change photo' : 'Upload photo'}
            </Button>
            {avatar && (
              <Button
                variant="ghost"
                size="icon"
                disabled={preparing}
                aria-label="Remove photo"
                onClick={() => {
                  setAvatar(null);
                  setImageError('');
                }}
              >
                <Trash2 />
              </Button>
            )}
          </div>
          <p className="profile-hint">JPG, PNG, or WebP · Up to 5 MB</p>
          {imageError && (
            <p className="form-error" role="alert">
              {imageError}
            </p>
          )}
        </section>
        <section className="surface profile-details-card" aria-labelledby="profile-details-title">
          <h2 id="profile-details-title">Personal information</h2>
          <div className="profile-fields">
            <div className="form-field">
              <label htmlFor="profile-name">Display name</label>
              <input
                id="profile-name"
                autoComplete="name"
                maxLength={60}
                {...register('name')}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'profile-name-error' : undefined}
              />
              {errors.name && (
                <small id="profile-name-error" role="alert">
                  {errors.name.message}
                </small>
              )}
            </div>
            <div className="form-field">
              <label htmlFor="profile-email">Sign-in email</label>
              <input id="profile-email" type="email" value={user.email} readOnly />
              <p className="profile-hint">Managed by the demo sign-in configuration.</p>
            </div>
            <div className="form-field">
              <label htmlFor="profile-phone">Phone number</label>
              <input
                id="profile-phone"
                type="tel"
                autoComplete="tel"
                maxLength={30}
                {...register('phone')}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'profile-phone-error' : undefined}
              />
              {errors.phone && (
                <small id="profile-phone-error" role="alert">
                  {errors.phone.message}
                </small>
              )}
            </div>
            <div className="form-field">
              <label htmlFor="profile-status">Status message</label>
              <input
                id="profile-status"
                maxLength={80}
                placeholder="Set a short status"
                {...register('statusMessage')}
              />
            </div>
            <div className="form-field profile-bio">
              <label htmlFor="profile-bio">Bio</label>
              <textarea id="profile-bio" maxLength={250} rows={3} {...register('bio')} />
            </div>
          </div>
          <div className="profile-access">
            <ShieldCheck /> <span>Super Admin</span>
            <span className="profile-account-state">
              {user.status === 'ACTIVE' ? 'Active account' : 'Suspended account'}
            </span>
          </div>
          {saveError && (
            <p className="form-error" role="alert">
              {saveError}
            </p>
          )}
          <div className="profile-save-actions">
            <Button
              variant="outline"
              disabled={!dirty || preparing}
              onClick={() => {
                reset();
                setAvatar(initial.avatar);
                setImageError('');
                setSaveError('');
              }}
            >
              Discard changes
            </Button>
            <Button type="submit" disabled={!dirty || preparing}>
              <Save /> Save changes
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
}
