import { LocalDb } from "./local-db";

export interface SettingsProfile {
    id?: number;
    name: string;
    description?: string;
    isDefault?: boolean;
    createdAt?: number;
    updatedAt?: number;
    // Which game titles this profile auto-applies to (titleSlug array)
    autoApplyTo?: string[];
    // Per-category settings snapshots
    globalSettings?: Record<string, any>;
    streamSettings?: Record<string, any>;
}

export class SettingsProfilesTable {
    static readonly TABLE_NAME = 'settings_profiles';

    private static async ensureTable(db: IDBDatabase) {
        if (!db.objectStoreNames.contains(SettingsProfilesTable.TABLE_NAME)) {
            const store = db.createObjectStore(SettingsProfilesTable.TABLE_NAME, {
                keyPath: 'id',
                autoIncrement: true,
            });
            store.createIndex('byName', 'name', { unique: false });
            store.createIndex('byDefault', 'isDefault', { unique: false });
        }
    }

    static async open() {
        const db = await LocalDb.getInstance().open();
        await this.ensureTable(db);
        return db;
    }

    static async getAll(): Promise<SettingsProfile[]> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.TABLE_NAME, 'readonly');
            const req = tx.objectStore(this.TABLE_NAME).getAll();
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    static async get(id: number): Promise<SettingsProfile | undefined> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.TABLE_NAME, 'readonly');
            const req = tx.objectStore(this.TABLE_NAME).get(id);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    static async getByName(name: string): Promise<SettingsProfile | undefined> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.TABLE_NAME, 'readonly');
            const index = tx.objectStore(this.TABLE_NAME).index('byName');
            const req = index.get(name);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    static async getDefault(): Promise<SettingsProfile | undefined> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.TABLE_NAME, 'readonly');
            const index = tx.objectStore(this.TABLE_NAME).index('byDefault');
            const req = index.get(IDBKeyRange.only(true));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }

    static async add(profile: Omit<SettingsProfile, 'id'>): Promise<number> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.TABLE_NAME, 'readwrite');
            const req = tx.objectStore(this.TABLE_NAME).add({
                ...profile,
                createdAt: Date.now(),
                updatedAt: Date.now(),
            } as SettingsProfile);
            req.onsuccess = () => resolve(req.result as number);
            req.onerror = () => reject(req.error);
        });
    }

    static async update(id: number, changes: Partial<SettingsProfile>): Promise<void> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.TABLE_NAME, 'readwrite');
            const store = tx.objectStore(this.TABLE_NAME);
            const getReq = store.get(id);
            getReq.onsuccess = () => {
                const existing = getReq.result;
                if (!existing) { reject(new Error(`Profile ${id} not found`)); return; }
                const updated = { ...existing, ...changes, id, updatedAt: Date.now() };
                const putReq = store.put(updated);
                putReq.onsuccess = () => resolve();
                putReq.onerror = () => reject(putReq.error);
            };
            getReq.onerror = () => reject(getReq.error);
        });
    }

    static async remove(id: number): Promise<void> {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(this.TABLE_NAME, 'readwrite');
            const req = tx.objectStore(this.TABLE_NAME).delete(id);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
    }

    static async findByTitleSlug(titleSlug: string): Promise<SettingsProfile | undefined> {
        const all = await this.getAll();
        return all.find(p => p.autoApplyTo?.includes(titleSlug));
    }
}
