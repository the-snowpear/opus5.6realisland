const KEY = 'canming-tianjue';
const DEFAULTS = { quality: undefined, markers: true, sound: true, governor: true };

const stored = () => JSON.parse(localStorage.getItem(KEY) ?? '{}');

/** 用户偏好：地址栏参数 ?quality= 优先于本地存储。 */
export const loadPreferences = () => {
  const quality = new URLSearchParams(location.search).get('quality');
  return { ...DEFAULTS, ...stored(), ...(quality && { quality }) };
};

export const savePreference = (name, value) => localStorage.setItem(KEY, JSON.stringify({ ...stored(), [name]: value }));

/** 更换画质需重新载入页面，其间记下所在之处，归来时接续。 */
export const leaveBookmark = (bookmark) => sessionStorage.setItem(KEY, JSON.stringify(bookmark));

export const takeBookmark = () => {
  const bookmark = JSON.parse(sessionStorage.getItem(KEY));
  sessionStorage.removeItem(KEY);
  return bookmark;
};
