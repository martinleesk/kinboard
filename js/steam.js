/**
 * Steam auth hook for a future Steam build.
 *
 * When the page runs under the Steam client, set `globalThis.KinboardSteam`
 * before the UI boots:
 *
 *   KinboardSteam.login = async () => ({ steamid, name, avatar })
 *   KinboardSteam.addFriend = (steamid) => steamworks.friends.invite(steamid)
 *   KinboardSteam.invite = () => steamworks.overlay.activateInviteDialog()
 *
 * The overlay may also inject `globalThis.__STEAM_USER__`.
 * With neither present, login returns a local dev session and says so.
 */

export function readInjectedSteamUser() {
  const injected = globalThis.__STEAM_USER__;
  if (injected?.steamid && injected?.name) {
    return {
      steamid: String(injected.steamid),
      name: String(injected.name),
      avatar: injected.avatar || null,
      source: "steam",
    };
  }
  return null;
}

export async function loginSteam() {
  const injected = readInjectedSteamUser();
  if (injected) return { ok: true, mock: false, user: injected };
  if (typeof globalThis.KinboardSteam?.login === "function") {
    const user = await globalThis.KinboardSteam.login();
    if (user?.steamid && user?.name) {
      return {
        ok: true,
        mock: false,
        user: {
          steamid: String(user.steamid),
          name: String(user.name),
          avatar: user.avatar || null,
          source: "steam",
        },
      };
    }
  }
  return {
    ok: true,
    mock: true,
    user: {
      steamid: "76561198000000000",
      name: "碼頭旅人",
      avatar: null,
      source: "mock",
    },
  };
}

export async function inviteSteamFriend() {
  const invite = globalThis.KinboardSteam?.invite;
  if (typeof invite !== "function") {
    return {
      ok: false,
      mock: true,
      message: "未偵測到 Steam 用戶端。邀請好友會在 Steam 用戶端送出。",
    };
  }
  try {
    const result = await invite();
    return { ok: true, mock: false, message: "已交俾 Steam 送出邀請。", result };
  } catch {
    return { ok: false, mock: false, message: "Steam 邀請送唔出。" };
  }
}

export async function addSteamFriend(steamid) {
  const addFriend = globalThis.KinboardSteam?.addFriend;
  if (!steamid || typeof addFriend !== "function") {
    return {
      ok: false,
      mock: true,
      message: "未偵測到 Steam。加好友會在 Steam 用戶端送出邀請。",
    };
  }
  try {
    const result = await addFriend(steamid);
    return { ok: true, mock: false, result, message: "已交俾 Steam 處理邀請。" };
  } catch {
    return { ok: false, mock: false, message: "Steam 加好友送唔出。" };
  }
}
