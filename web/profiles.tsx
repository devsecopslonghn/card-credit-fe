import { useState } from 'react';
import type { Card, CardProfile } from '../shared/domain';
import { validateProfile } from '../shared/validation';

export function profileError(message: string) {
  switch (message) {
    case 'Source and verification date required': return 'Nhập cả nguồn công khai và ngày đối chiếu khi ghi điều kiện hoặc ảnh mẫu. Ngày đối chiếu không được sau hôm nay.';
    case 'Unsafe public link': return 'Chỉ dùng liên kết HTTPS công khai, không có thông tin đăng nhập, tham số hoặc dấu #.';
    case 'Sensitive card information': return 'Không nhập số thẻ, mã bảo mật, mật khẩu hoặc mã truy cập.';
    case 'Invalid card profile': return 'Kiểm tra hồ sơ sản phẩm. Để xóa toàn bộ hồ sơ, hãy chọn “Xóa hồ sơ khi lưu”.';
  }
}

export function readProfile(form: FormData, previous?: CardProfile) {
  if (form.has('removeProfile')) return undefined;
  if (!form.has('profileChanged')) return previous;
  const field = (key: keyof CardProfile) => String(form.get(key) ?? '').trim() || null;
  const profile: CardProfile = {
    issuer: field('issuer'), product: field('product'), artUrl: field('artUrl'),
    terms: field('terms'), sourceUrl: field('sourceUrl'), verifiedOn: field('verifiedOn'), notes: field('notes')
  };
  if (!previous && !Object.values(profile).some(Boolean)) return undefined;
  return validateProfile(profile);
}

export function ProfileEditor({ profile, today }: { profile?: CardProfile; today: string }) {
  const [remove, setRemove] = useState(false);
  const [changed, setChanged] = useState(false);
  return <details className="profile-editor">
    <summary>Hồ sơ sản phẩm (tùy chọn){remove && ' · Sẽ xóa'}</summary>
    <p className="muted">Chỉ dùng thông tin công khai. Không nhập số thẻ, mã bảo mật, mật khẩu, mã OTP hoặc ảnh chụp thẻ cá nhân.</p>
    {changed && <input type="hidden" name="profileChanged" value="yes" />}
    <fieldset disabled={remove} onChange={() => setChanged(true)}>
      <div className="fields">
        <label>Ngân hàng phát hành<input name="issuer" autoComplete="off" maxLength={80} defaultValue={profile?.issuer ?? ''} /></label>
        <label>Tên sản phẩm<input name="product" autoComplete="off" maxLength={120} defaultValue={profile?.product ?? ''} /></label>
      </div>
      <label>Điều kiện ưu đãi<textarea name="terms" rows={3} maxLength={500} defaultValue={profile?.terms ?? ''} /></label>
      <label>Liên kết ảnh mẫu công khai<input name="artUrl" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://" maxLength={512} defaultValue={profile?.artUrl ?? ''} /></label>
      <p className="muted">Điều kiện và ảnh mẫu cần nguồn cùng ngày đối chiếu. Dùng liên kết HTTPS công khai, không kèm tham số. Sổ chỉ mở liên kết khi bạn chọn.</p>
      <div className="fields">
        <label>Nguồn công khai<input name="sourceUrl" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://" maxLength={512} defaultValue={profile?.sourceUrl ?? ''} /></label>
        <label>Ngày đối chiếu nguồn<input name="verifiedOn" type="date" max={today} defaultValue={profile?.verifiedOn ?? ''} /></label>
      </div>
      <label>Ghi chú sản phẩm<textarea name="notes" rows={2} maxLength={250} defaultValue={profile?.notes ?? ''} /></label>
    </fieldset>
    {profile && <label className="remove-profile"><input type="checkbox" name="removeProfile" checked={remove} onChange={e => setRemove(e.target.checked)} />Xóa hồ sơ khi lưu</label>}
  </details>;
}

function Reference({ url, label }: { url: string; label: string }) {
  return <a href={url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
    {label} · {new URL(url).hostname} ↗
  </a>;
}

function ProfileDetails({ profile }: { profile: CardProfile }) {
  // Stored records can predate this client. Re-check before creating any links.
  try { validateProfile(profile); }
  catch { return <small className="negative">Hồ sơ cần kiểm tra lại.</small>; }
  return <details className="product-info">
    <summary>Xem hồ sơ sản phẩm</summary>
    {profile.terms ? <>
      <b>Điều kiện ưu đãi</b><p>{profile.terms}</p>
      <small>Điều kiện có thể thay đổi. Chỉ cashback đã ghi có mới được tính vào sổ.</small>
    </> : <small>Chưa có điều kiện ưu đãi được đối chiếu.</small>}
    {profile.sourceUrl && profile.verifiedOn && <>
      <small>Đối chiếu ngày <time dateTime={profile.verifiedOn}>{profile.verifiedOn.split('-').reverse().join('/')}</time></small>
      <Reference label="Nguồn" url={profile.sourceUrl} />
    </>}
    {profile.artUrl && <Reference label="Xem ảnh mẫu" url={profile.artUrl} />}
    {profile.notes && <><b>Ghi chú sản phẩm</b><p>{profile.notes}</p></>}
  </details>;
}

export function productName(profile?: CardProfile) {
  return [profile?.issuer, profile?.product].filter(Boolean).join(' · ');
}

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');

export function CardList({ cards, onEdit }: { cards: Card[]; onEdit: (card: Card) => void }) {
  const [query, setQuery] = useState('');
  if (!cards.length) return null;
  const terms = normalize(query).trim().split(/\s+/);
  const matches = cards.filter(({ name, profile }) => {
    const text = normalize([name, productName(profile), profile?.terms, profile?.notes].join(' '));
    return terms.every(term => text.includes(term));
  });
  return <>
    <label className="card-search">Tìm thẻ
      <input type="search" autoComplete="off" placeholder="Tên thẻ, ngân hàng, ưu đãi…" value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    {!matches.length && <p>Không tìm thấy thẻ phù hợp.</p>}
    {matches.map(card => <div className="saved-card" key={card.id}>
      <div className="list-row">
        <div><b>{card.name}</b>
          {productName(card.profile) && <small>{productName(card.profile)}</small>}
          <small>{card.openingDebt === null ? 'Thiếu dư nợ ban đầu · ' : card.debtBasis === 'used-limit' ? 'Tạm tính · ' : ''}
            Sao kê ngày {card.statementDay ?? 'chưa rõ'} · Hạn {card.dueDate ? card.dueDate.split('-').reverse().join('/') : 'chưa rõ'}</small>
        </div>
        <button className="text-button" onClick={() => onEdit(card)}>Sửa</button>
      </div>
      {card.profile && <ProfileDetails profile={card.profile} />}
    </div>)}
  </>;
}
