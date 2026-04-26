import { SettingsProfilesTable, type SettingsProfile } from "@/utils/local-db/settings-profiles-table";
import { STORAGE, getGlobalPref, setGlobalPref } from "@/utils/pref-utils";
import { GlobalPref, StreamPref } from "@/enums/pref-keys";
import { BxEventBus } from "@/utils/bx-event-bus";
import { Toast } from "@/utils/toast";
import { t } from "@/utils/translation";

const PROFILE_GLOBAL_PREFS: GlobalPref[] = [
    GlobalPref.SERVER_REGION,
    GlobalPref.SERVER_BYPASS_RESTRICTION,
    GlobalPref.SERVER_PREFER_IPV6,
    GlobalPref.STREAM_PREFERRED_LOCALE,
    GlobalPref.STREAM_RESOLUTION,
    GlobalPref.STREAM_CODEC_PROFILE,
    GlobalPref.STREAM_MAX_VIDEO_BITRATE,
    GlobalPref.STREAM_PREVENT_RESOLUTION_DROPS,
    GlobalPref.STREAM_COMBINE_SOURCES,
    GlobalPref.TOUCH_CONTROLLER_MODE,
    GlobalPref.TOUCH_CONTROLLER_AUTO_OFF,
    GlobalPref.TOUCH_CONTROLLER_DEFAULT_OPACITY,
    GlobalPref.TOUCH_CONTROLLER_STYLE_STANDARD,
    GlobalPref.TOUCH_CONTROLLER_STYLE_CUSTOM,
    GlobalPref.GAME_BAR_POSITION,
    GlobalPref.NATIVE_MKB_MODE,
    GlobalPref.NATIVE_MKB_FORCED_GAMES,
    GlobalPref.MKB_ENABLED,
    GlobalPref.MKB_HIDE_IDLE_CURSOR,
    GlobalPref.SCREENSHOT_APPLY_FILTERS,
    GlobalPref.BLOCK_TRACKING,
    GlobalPref.BLOCK_FEATURES,
    GlobalPref.LOADING_SCREEN_GAME_ART,
    GlobalPref.LOADING_SCREEN_SHOW_WAIT_TIME,
    GlobalPref.LOADING_SCREEN_ROCKET,
    GlobalPref.UI_THEME,
    GlobalPref.UI_IMAGE_QUALITY,
    GlobalPref.UI_REDUCE_ANIMATIONS,
    GlobalPref.UI_CONTROLLER_FRIENDLY,
    GlobalPref.UI_LAYOUT,
    GlobalPref.UI_SCROLLBAR_HIDE,
    GlobalPref.UI_HIDE_SECTIONS,
    GlobalPref.UI_GAME_CARD_SHOW_WAIT_TIME,
    GlobalPref.UI_SIMPLIFY_STREAM_MENU,
    GlobalPref.UI_DISABLE_FEEDBACK_DIALOG,
    GlobalPref.UI_CONTROLLER_SHOW_STATUS,
    GlobalPref.UI_SKIP_SPLASH_VIDEO,
    GlobalPref.UI_HIDE_SYSTEM_MENU_ICON,
    GlobalPref.AUDIO_MIC_ON_PLAYING,
    GlobalPref.AUDIO_VOLUME_CONTROL_ENABLED,
    GlobalPref.REMOTE_PLAY_STREAM_RESOLUTION,
    GlobalPref.REMOTE_PLAY_PREFER_IPV6,
    GlobalPref.GAME_FORTNITE_FORCE_CONSOLE,
];

const PROFILE_STREAM_PREFS: StreamPref[] = [
    StreamPref.MOUSE_SENSITIVITY_HINT,
    StreamPref.MOUSE_VERTICAL_MULTIPLIER,
    StreamPref.STREAM_STATS_POSITION,
    StreamPref.STREAM_STATS_SHOWN,
    StreamPref.STREAM_STATS_TYPE,
    StreamPref.MKB_ENABLED,
    StreamPref.MKB_SHOW_CURSOR,
    StreamPref.MKB_LOCK_CURSOR,
    StreamPref.MKB_AUTO_UNLOCK,
    StreamPref.MKB_SENSITIVITY,
    StreamPref.MKB_ANTI_DEADZONE,
    StreamPref.MKB_MOUSE_SPEED,
    StreamPref.MKB_INVERT_Y,
    StreamPref.MKB_TURBO_MODE_ENABLED,
    StreamPref.MKB_TURBO_MODE_RATE,
    StreamPref.MKB_TURBO_MODE_INITIAL_DELAY,
    StreamPref.VIRTUAL_CONTROLLER_ENABLED,
    StreamPref.VIRTUAL_CONTROLLER_STYLE,
    StreamPref.VIRTUAL_CONTROLLER_THEME,
    StreamPref.VIRTUAL_CONTROLLER_OPACITY,
    StreamPref.VIRTUAL_CONTROLLER_HAPTIC_FEEDBACK_ENABLED,
    StreamPref.VIBRATION_ENABLED,
    StreamPref.VIBRATION_STRENGTH_MOTOR_LEFT,
    StreamPref.VIBRATION_STRENGTH_MOTOR_RIGHT,
    StreamPref.VIBRATION_TRIGGER_THROTTLE,
    StreamPref.LOCAL_CO_OP_ENABLED,
    StreamPref.GAME_SPECIFIC_SETTINGS_ENABLED,
];

export class SettingsProfilesManager {
    private static instance: SettingsProfilesManager;
    private static getInstance = () => SettingsProfilesManager.instance ?? (SettingsProfilesManager.instance = new SettingsProfilesManager());

    /** Current active profile id */
    private currentProfileId: number | null = null;
    /** Pending auto-apply profile (used during game startup) */
    private pendingAutoProfile: SettingsProfile | null = null;

    static getActiveProfileId(): number | null {
        return SettingsProfilesManager.getInstance().currentProfileId;
    }

    /** Snapshot current global + stream settings into a profile object */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    static snapshotCurrentSettings(profileName: string, description?: string): Omit<SettingsProfile, 'id' | 'createdAt' | 'updatedAt'> {
        const globalSettings: Record<string, any> = {};
        for (const pref of PROFILE_GLOBAL_PREFS) {
            globalSettings[pref] = getGlobalPref(pref as any);
        }

        const streamStorage = STORAGE.Stream;
        const streamSettings: Record<string, any> = {};
        const allStreamPrefs = Object.keys(streamStorage.getDefinition(StreamPref.AUDIO_VOLUME) ? {} : {}) as StreamPref[];
        // Snapshot all stream prefs that have definitions
        try {
            const defs = (streamStorage as any).definitions as Record<StreamPref, any>;
            for (const pref of Object.keys(defs) as StreamPref[]) {
                try {
                    streamSettings[pref] = streamStorage.getSetting(pref);
                } catch {
                    // skip
                }
            }
        } catch {
            // fallback: snapshot common ones
            for (const pref of PROFILE_STREAM_PREFS) {
                try {
                    streamSettings[pref] = streamStorage.getSetting(pref);
                } catch {
                    // skip
                }
            }
        }

        return {
            name: profileName,
            description,
            globalSettings,
            streamSettings,
            isDefault: false,
            autoApplyTo: [],
        };
    }

    /** Create a new profile from current settings */
    static async createProfile(name: string, description?: string): Promise<number> {
        const snapshot = SettingsProfilesManager.snapshotCurrentSettings(name, description);
        const id = await SettingsProfilesTable.add(snapshot);
        Toast.show(t('settings-profile'), t('profile-created').replace('{name}', name));
        return id;
    }

    /** Update an existing profile with current settings */
    static async updateProfile(id: number, name?: string, description?: string): Promise<void> {
        const snapshot = SettingsProfilesManager.snapshotCurrentSettings(
            name ?? 'Profile',
            description
        );
        await SettingsProfilesTable.update(id, snapshot);
        Toast.show(t('settings-profile'), t('profile-updated'));
    }

    /** Apply a profile's settings to global + stream storage */
    static async applyProfile(id: number): Promise<void> {
        const profile = await SettingsProfilesTable.get(id);
        if (!profile) return;

        // Apply global settings
        if (profile.globalSettings) {
            for (const [pref, value] of Object.entries(profile.globalSettings)) {
                try {
                    setGlobalPref(pref as GlobalPref, value, 'ui');
                } catch {
                    // skip unknown prefs
                }
            }
        }

        // Apply stream settings
        if (profile.streamSettings) {
            const streamStorage = STORAGE.Stream;
            for (const [pref, value] of Object.entries(profile.streamSettings)) {
                try {
                    (streamStorage as any).setSetting(pref, value, 'ui');
                } catch {
                    // skip unknown prefs
                }
            }
        }

        SettingsProfilesManager.getInstance().currentProfileId = id;
        BxEventBus.Script.emit('profile.applied', { id, name: profile.name });
        Toast.show(t('settings-profile'), t('profile-applied').replace('{name}', profile.name));
    }

    /** Delete a profile */
    static async deleteProfile(id: number): Promise<void> {
        const profile = await SettingsProfilesTable.get(id);
        if (!profile) return;
        await SettingsProfilesTable.remove(id);
        if (SettingsProfilesManager.getInstance().currentProfileId === id) {
            SettingsProfilesManager.getInstance().currentProfileId = null;
        }
        Toast.show(t('settings-profile'), t('profile-deleted').replace('{name}', profile.name));
    }

    /** Export a profile as JSON */
    static async exportProfile(id: number): Promise<string> {
        const profile = await SettingsProfilesTable.get(id);
        if (!profile) throw new Error('Profile not found');
        const { id: _id, ...exportable } = profile;
        return JSON.stringify(exportable, null, 2);
    }

    /** Import a profile from JSON */
    static async importProfile(json: string): Promise<number> {
        const data = JSON.parse(json) as SettingsProfile;
        // Clear id so it gets a new one
        const { id: _id, ...importable } = data;
        const profileId = await SettingsProfilesTable.add({
            ...importable,
            name: importable.name + ' (imported)',
            createdAt: Date.now(),
            updatedAt: Date.now(),
        } as SettingsProfile);
        Toast.show(t('settings-profile'), t('profile-imported').replace('{name}', importable.name));
        return profileId;
    }

    /** Set auto-apply title slugs for a profile */
    static async setAutoApply(id: number, titleSlugs: string[]): Promise<void> {
        await SettingsProfilesTable.update(id, { autoApplyTo: titleSlugs });
    }

    /** Called when a game starts — auto-applies profile if one matches */
    static async autoApplyForTitle(titleSlug: string): Promise<void> {
        const profile = await SettingsProfilesTable.findByTitleSlug(titleSlug);
        if (profile && profile.id) {
            SettingsProfilesManager.getInstance().pendingAutoProfile = profile;
            await SettingsProfilesManager.applyProfile(profile.id);
            SettingsProfilesManager.getInstance().pendingAutoProfile = null;
        }
    }

    static async getAllProfiles(): Promise<SettingsProfile[]> {
        return SettingsProfilesTable.getAll();
    }

    static async getProfile(id: number): Promise<SettingsProfile | undefined> {
        return SettingsProfilesTable.get(id);
    }
}
