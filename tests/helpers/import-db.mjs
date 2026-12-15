/** Small D1 test double with atomic update guards and controllable storage failures. */
export function fakeImportDb({ tableExists = true, record = null } = {}) {
  const state = { tableExists, record, creates: 0, writes: 0, reads: 0, failRead: false, failWrite: false, failCreate: false, beforeWrite: null, controlTable: false, control: null, failControl: false };
  return {
    state,
    prepare(sql) {
      return {
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          state.reads++;
          if (state.failRead) throw new Error('D1 storage unavailable: private diagnostic');
          if (sql.includes('FROM ea_refresh_control')) {
            if (state.failControl) throw new Error('D1 control unavailable');
            if (!state.controlTable) throw new Error('D1_ERROR: no such table: ea_refresh_control');
            return state.control ? structuredClone(state.control) : null;
          }
          if (!state.tableExists) throw new Error('D1_ERROR: no such table: ea_manual_snapshot: SQLITE_ERROR');
          if (!/^SELECT (id|data_json, updated_at) FROM ea_manual_snapshot WHERE id = 1$/.test(sql)) throw new Error('Unexpected read SQL');
          return state.record ? structuredClone(state.record) : null;
        },
        async run() {
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS ea_refresh_control')) {
            if (state.failControl) throw new Error('D1 control unavailable');
            state.controlTable = true;
            return { success: true, meta: { changes: 0 } };
          }
          if (sql.startsWith('INSERT INTO ea_refresh_control')) {
            if (state.failControl || !state.controlTable) throw new Error('D1 control unavailable');
            const [token, lease_until, last_attempt_at, now, gap, retry] = this.values;
            const current = state.control;
            if (current && !(current.lease_until <= now && current.last_attempt_at <= gap && current.retry_after <= retry)) return { success: true, meta: { changes: 0 } };
            state.control = { token, lease_until, last_attempt_at, retry_after: current?.retry_after || 0, last_error: current?.last_error || '' };
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE ea_refresh_control')) {
            const [retry_after, last_error, token] = this.values;
            if (!state.control || state.control.token !== token) return { success: true, meta: { changes: 0 } };
            Object.assign(state.control, { token:'', lease_until:0, retry_after, last_error });
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.startsWith('CREATE TABLE IF NOT EXISTS ea_manual_snapshot')) {
            if (state.failCreate) throw new Error('D1 DDL unavailable: private diagnostic');
            state.tableExists = true;
            state.creates++;
            return { success: true, meta: { changes: 0 } };
          }
          if (!sql.startsWith('INSERT INTO ea_manual_snapshot')) throw new Error('Unexpected write SQL');
          if (state.failWrite) return { success: false, meta: { changes: 0 } };
          if (!state.tableExists) throw new Error('D1_ERROR: no such table: ea_manual_snapshot');
          if (state.beforeWrite) { const hook = state.beforeWrite; state.beforeWrite = null; await hook(state); }
          const [data_json, updated_at, expected] = this.values;
          if (state.record && state.record.updated_at !== expected) return { success: true, meta: { changes: 0 } };
          state.record = { id: 1, data_json, updated_at };
          state.writes++;
          return { success: true, meta: { changes: 1 } };
        },
      };
    },
  };
}
