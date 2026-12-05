import { normalizarEscala, type Escala } from "@escalados/domain";

export interface ScheduleRepository {
  readonly sourceToken?: string;
  listar(): Promise<Escala[]>;
  obter(id: string): Promise<Escala | undefined>;
  criarInicial(escala: Escala): Promise<void>;
  salvar(escala: Escala): Promise<void>;
  trocarMes(atualId: string, novaEscala: Escala): Promise<void>;
  manterSomente(id: string): Promise<void>;
  excluir(id: string): Promise<void>;
  obterRascunho(id: string): Promise<string | undefined>;
  salvarRascunho(id: string, value: string): Promise<void>;
  ultimaEscala(): Promise<string | undefined>;
  marcarUltimaEscala(id: string): Promise<void>;
}

export const STORAGE_SYNC_CHANNEL = "escalados-storage";

const DB_NAME = "escalados-local";
const DB_VERSION = 3;

export class IndexedDbScheduleRepository implements ScheduleRepository {
  private connection?: Promise<IDBDatabase>;
  readonly sourceToken = Math.random().toString(36).slice(2);

  private abrir(): Promise<IDBDatabase> {
    if (this.connection) return this.connection;
    this.connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = event => {
        const db = request.result;
        if (!db.objectStoreNames.contains("escalas")) db.createObjectStore("escalas", { keyPath: "id" });
        if (!db.objectStoreNames.contains("rascunhos")) db.createObjectStore("rascunhos");
        if (!db.objectStoreNames.contains("preferencias")) db.createObjectStore("preferencias");
        if ((event as IDBVersionChangeEvent).oldVersion < 3) {
          const cursorRequest = request.transaction!.objectStore("escalas").openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            cursor.update(normalizarEscala(cursor.value as Escala));
            cursor.continue();
          };
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); this.connection = undefined; };
        resolve(request.result);
      };
      request.onerror = () => { this.connection = undefined; reject(new Error("error.openStorage")); };
      request.onblocked = () => { this.connection = undefined; reject(new Error("error.closeTabs")); };
    });
    return this.connection;
  }

  private async request<T>(store: string, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.abrir();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = action(tx.objectStore(store));
      let result: T | undefined;
      req.onsuccess = () => { result = req.result; };
      req.onerror = () => reject(new Error("error.accessStorage"));
      tx.oncomplete = () => resolve(result as T);
      tx.onabort = () => reject(new Error("error.cancelWrite"));
      tx.onerror = () => reject(new Error("error.finishWrite"));
    });
  }

  private async transacao(stores: string[], work: (tx: IDBTransaction, abort: (error: string) => void) => void): Promise<void> {
    const db = await this.abrir();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(stores, "readwrite");
      let failure: Error | undefined;
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(failure ?? new Error("error.cancelWrite"));
      tx.onerror = () => { failure ??= new Error("error.finishWrite"); };
      const abort = (code: string) => {
        if (failure) return;
        failure = new Error(code);
        try { tx.abort(); } catch { reject(failure); }
      };
      try { work(tx, abort); } catch { abort("error.finishWrite"); }
    });
  }

  private validarEscalaAtiva(tx: IDBTransaction, id: string, abort: (error: string) => void, onValid: () => void) {
    const requestEscalas = tx.objectStore("escalas").getAll() as IDBRequest<Escala[]>;
    const requestAtiva = tx.objectStore("preferencias").get("ultimaEscala") as IDBRequest<string | undefined>;
    let escalas: Escala[] | undefined;
    let ativa: string | undefined;
    const conferir = () => {
      if (!escalas || ativa === undefined && requestAtiva.readyState !== "done") return;
      if (escalas.length > 1) { abort("error.legacyMustResolve"); return; }
      if (escalas.length !== 1 || escalas[0].id !== id || ativa !== id) { abort("error.staleSchedule"); return; }
      onValid();
    };
    requestEscalas.onsuccess = () => { escalas = requestEscalas.result; conferir(); };
    requestAtiva.onsuccess = () => { ativa = requestAtiva.result; conferir(); };
    requestEscalas.onerror = requestAtiva.onerror = () => abort("error.accessStorage");
  }

  private notificarOutrasAbas() {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(STORAGE_SYNC_CHANNEL);
    channel.postMessage({ type: "reload", source: this.sourceToken });
    window.setTimeout(() => channel.close(), 0);
  }

  async listar(): Promise<Escala[]> {
    return (await this.request<Escala[]>("escalas", "readonly", store => store.getAll())).map(normalizarEscala).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  }

  async obter(id: string): Promise<Escala | undefined> {
    const escala = await this.request<Escala | undefined>("escalas", "readonly", store => store.get(id));
    return escala ? normalizarEscala(escala) : undefined;
  }

  async criarInicial(escala: Escala): Promise<void> {
    await this.transacao(["escalas", "preferencias"], (tx, abort) => {
      const store = tx.objectStore("escalas");
      const request = store.getAll();
      request.onsuccess = () => {
        if (request.result.length > 1) { abort("error.legacyMustResolve"); return; }
        if (request.result.length) { abort("error.scheduleAlreadyExists"); return; }
        store.add(escala);
        tx.objectStore("preferencias").put(escala.id, "ultimaEscala");
      };
      request.onerror = () => abort("error.accessStorage");
    });
    this.notificarOutrasAbas();
  }

  async salvar(escala: Escala): Promise<void> {
    await this.transacao(["escalas", "preferencias"], (tx, abort) => {
      this.validarEscalaAtiva(tx, escala.id, abort, () => { tx.objectStore("escalas").put(escala); });
    });
  }

  async trocarMes(atualId: string, novaEscala: Escala): Promise<void> {
    await this.transacao(["escalas", "rascunhos", "preferencias"], (tx, abort) => {
      this.validarEscalaAtiva(tx, atualId, abort, () => {
        tx.objectStore("escalas").delete(atualId);
        tx.objectStore("escalas").put(novaEscala);
        tx.objectStore("rascunhos").delete(atualId);
        tx.objectStore("preferencias").put(novaEscala.id, "ultimaEscala");
      });
    });
    this.notificarOutrasAbas();
  }

  async manterSomente(id: string): Promise<void> {
    await this.transacao(["escalas", "rascunhos", "preferencias"], (tx, abort) => {
      const scales = tx.objectStore("escalas");
      const requestValues = scales.getAll() as IDBRequest<Escala[]>;
      const requestKeys = scales.getAllKeys();
      let values: Escala[] | undefined;
      let keys: IDBValidKey[] | undefined;
      const reconcile = () => {
        if (!values || !keys) return;
        if (!values.some(item => item.id === id)) { abort("error.legacySelection"); return; }
        for (let index = 0; index < keys.length; index++) {
          const scale = values[index];
          if (scale?.id !== id) {
            scales.delete(keys[index]);
            if (scale) tx.objectStore("rascunhos").delete(scale.id);
          }
        }
        tx.objectStore("preferencias").put(id, "ultimaEscala");
      };
      requestValues.onsuccess = () => { values = requestValues.result; reconcile(); };
      requestKeys.onsuccess = () => { keys = requestKeys.result; reconcile(); };
      requestValues.onerror = requestKeys.onerror = () => abort("error.accessStorage");
    });
    this.notificarOutrasAbas();
  }

  async excluir(id: string): Promise<void> {
    await this.transacao(["escalas", "rascunhos", "preferencias"], (tx, abort) => {
      this.validarEscalaAtiva(tx, id, abort, () => {
        tx.objectStore("escalas").delete(id);
        tx.objectStore("rascunhos").delete(id);
        tx.objectStore("preferencias").delete("ultimaEscala");
      });
    });
    this.notificarOutrasAbas();
  }

  obterRascunho(id: string): Promise<string | undefined> { return this.request<string | undefined>("rascunhos", "readonly", store => store.get(id)); }

  async salvarRascunho(id: string, value: string): Promise<void> {
    await this.transacao(["escalas", "rascunhos", "preferencias"], (tx, abort) => {
      this.validarEscalaAtiva(tx, id, abort, () => { tx.objectStore("rascunhos").put(value, id); });
    });
  }

  ultimaEscala(): Promise<string | undefined> { return this.request<string | undefined>("preferencias", "readonly", store => store.get("ultimaEscala")); }

  async marcarUltimaEscala(id: string): Promise<void> {
    await this.transacao(["escalas", "preferencias"], (tx, abort) => {
      const request = tx.objectStore("escalas").getAll() as IDBRequest<Escala[]>;
      request.onsuccess = () => {
        if (request.result.length > 1) { abort("error.legacyMustResolve"); return; }
        if (request.result.length !== 1 || request.result[0].id !== id) { abort("error.staleSchedule"); return; }
        tx.objectStore("preferencias").put(id, "ultimaEscala");
      };
      request.onerror = () => abort("error.accessStorage");
    });
  }
}
