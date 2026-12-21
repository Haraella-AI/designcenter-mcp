/**
 * Designcenter MCP — DSH Client half.
 *
 * Adds a native configuration page (plugins.row.config) with one checkbox per
 * known official tool. The Host applies the same dictionary live via
 * loader/volatile-update; no MCP reconnect is needed to toggle a tool.
 */
window.__ModuleLoader__.load({
  id: '@local/designcenter-mcp',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'designcenterMcpConfig'

    const TOOLS = [
      {
        name: 'dc_connection_status', defaultEnabled: true,
        zh: ['连接状态', '检查 MCP 是否连接到正在运行的 Designcenter 会话。'],
        en: ['Connection status', 'Check whether MCP is connected to the running Designcenter session.'],
      },
      {
        name: 'dcopen-class-info', defaultEnabled: true,
        zh: ['类概览', '查看 NXOpen 类的方法、属性、基类与嵌套类型。'],
        en: ['Class overview', 'Inspect NXOpen methods, properties, base classes, and nested types.'],
      },
      {
        name: 'dcopen-keyword-search-tool', defaultEnabled: true,
        zh: ['关键字检索', '按类名、方法名和关键词查找 NXOpen API。'],
        en: ['Keyword search', 'Find NXOpen API classes and methods by keywords.'],
      },
      {
        name: 'dcopen-list-classes', defaultEnabled: true,
        zh: ['列出类', '列出指定 NXOpen 命名空间中的类。'],
        en: ['List classes', 'List classes in an NXOpen namespace.'],
      },
      {
        name: 'dcopen-list-namespaces', defaultEnabled: true,
        zh: ['列出命名空间', '列出 NXOpen 命名空间及类数量；上游当前会忽略 filter。'],
        en: ['List namespaces', 'List NXOpen namespaces and class counts; upstream currently ignores filter.'],
      },
      {
        name: 'dcopen-member-info', defaultEnabled: true,
        zh: ['成员详情', '查看类成员的完整签名、参数、返回类型和说明。'],
        en: ['Member details', 'Read a class member signature, parameters, return type, and description.'],
      },
      {
        name: 'dcopen-pattern-lookup-tool', defaultEnabled: true,
        zh: ['模式与陷阱', '检索已验证的 NXOpen 编程模式和常见错误。'],
        en: ['Patterns and pitfalls', 'Look up validated NXOpen patterns and known API pitfalls.'],
      },
      {
        name: 'dcopen-semantic-search-tool', defaultEnabled: true,
        zh: ['语义检索', '按自然语言意图搜索 API；首次调用可能触发数分钟索引构建。'],
        en: ['Semantic search', 'Search the API by natural-language intent; the first call may build an index for several minutes.'],
      },
      {
        name: 'dcopen-execute-tool', defaultEnabled: true,
        zh: ['实时 NXOpen 执行', '在运行中的 Designcenter 会话执行 Python，可修改模型并需人工确认。'],
        en: ['Live NXOpen execution', 'Run Python in the live Designcenter session; may modify the model and requires confirmation.'],
      },
      {
        name: 'explore-model-structure', defaultEnabled: false,
        zh: ['模型结构发现', '上游当前返回“Copilot 处于意外状态”；恢复前保持关闭。'],
        en: ['Explore model structure', 'Upstream currently returns a Copilot state error; keep off until repaired.'],
      },
      {
        name: 'read-model-data', defaultEnabled: false,
        zh: ['读取模型数据', '依赖模型结构发现的结果；上游失败期间不启用。'],
        en: ['Read model data', 'Depends on a valid structure discovery result; disabled while that upstream tool fails.'],
      },
      {
        name: 'dcopen-run-snippet-tool', defaultEnabled: false,
        zh: ['运行 Python 片段', '上游可能把异常报告为成功且不返回输出；暂不启用。'],
        en: ['Run Python snippet', 'Upstream may report success and no output even on exceptions; keep off for now.'],
      },
      {
        name: 'dcopen-run-journal-tool', defaultEnabled: false,
        zh: ['运行 Python Journal', '与片段工具相同，存在不可靠的成功回执；暂不启用。'],
        en: ['Run Python journal', 'Like the snippet tool, reports unreliable success receipts; keep off for now.'],
      },
    ]

    const zh = {
      title: 'Designcenter MCP 工具开关',
      summary: '逐项启用或停用官方 MCP 工具',
      intro: '勾选只修改草稿；点击“保存开关”后立即生效，无需重连或重启，并在下一轮模型请求中更新工具列表。被停用的工具也会被 ctx.designcenter 拒绝调用。标注“默认停用”的上游工具在故障修复前建议保持关闭。',
      save: '保存开关',
      discard: '撤销修改',
      reset: '恢复默认值',
      saving: '正在保存工具开关…',
      saved: '已保存；新的工具开关从下一轮模型请求开始生效。',
      rejected: '宿主未接受本次修改；草稿已保留，请检查后重试。',
      unavailable: '宿主没有把本插件的 Config 投影为设置表单。请检查插件管理器的加载错误后重试。',
      notWritable: '当前 profile 只读，无法保存。',
      dirty: '有未保存的修改',
      defaultOff: '上游异常，默认停用',
      riskOn: '风险工具，已启用',
      riskPending: '拟启用，保存前需确认',
      riskOffPending: '风险工具，待停用',
      riskTitle: '确认重新启用上游故障工具？',
      riskBody: '以下工具已确认存在失败或不可靠行为，重新启用后可能产生错误结果：',
      riskConfirm: '确认启用并保存',
      riskCancel: '取消',
    }
    const en = {
      title: 'Designcenter MCP tool switches',
      summary: 'Enable or disable each official MCP tool',
      intro: 'Checkboxes edit a draft. Click “Save switches” to apply it immediately without reconnecting or restarting; the tool list updates from the next model request. ctx.designcenter also rejects calls to disabled tools. Tools marked off by default should stay disabled until their upstream failures are fixed.',
      save: 'Save switches',
      discard: 'Discard',
      reset: 'Restore default values',
      saving: 'Saving tool switches…',
      saved: 'Saved; the new switches take effect from the next model request.',
      rejected: 'The Host did not accept this change. Your draft is still here; review it and try again.',
      unavailable: 'The Host did not project this row’s Config into a settings form. Check Plugin Manager diagnostics and retry.',
      notWritable: 'The current profile is read-only.',
      dirty: 'Unsaved changes',
      defaultOff: 'Upstream failure — off by default',
      riskOn: 'Risk tool — enabled',
      riskPending: 'Will enable — confirmation required',
      riskOffPending: 'Risk tool — pending disable',
      riskTitle: 'Re-enable failed upstream tools?',
      riskBody: 'These tools have confirmed failures or unreliable behavior. Enabling them may produce incorrect results:',
      riskConfirm: 'Enable and save',
      riskCancel: 'Cancel',
    }
    for (const tool of TOOLS) {
      zh[`tool.${tool.name}.label`] = tool.zh[0]
      zh[`tool.${tool.name}.hint`] = tool.zh[1]
      en[`tool.${tool.name}.label`] = tool.en[0]
      en[`tool.${tool.name}.hint`] = tool.en[1]
    }

    const styles = {
      wrap: { display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '820px' },
      title: { fontSize: '14px', fontWeight: 700 },
      intro: { fontSize: '12px', opacity: 0.72, lineHeight: 1.55, margin: 0 },
      list: { display: 'flex', flexDirection: 'column', gap: '2px' },
      row: {
        display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '9px 8px',
        borderRadius: '7px', cursor: 'pointer',
        background: 'color-mix(in srgb, currentColor 3%, transparent)',
      },
      checkbox: { width: '16px', height: '16px', marginTop: '2px', flex: '0 0 auto', accentColor: 'currentColor' },
      body: { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 },
      head: { display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' },
      label: { fontSize: '13px', fontWeight: 600 },
      code: { fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace', fontSize: '11px', opacity: 0.62 },
      hint: { fontSize: '12px', opacity: 0.68, lineHeight: 1.45 },
      badgeOff: {
        fontSize: '11px', opacity: 0.85, padding: '1px 6px', borderRadius: '999px',
        border: '1px solid color-mix(in srgb, currentColor 32%, transparent)',
      },
      riskBox: {
        display: 'flex', flexDirection: 'column', gap: '8px', padding: '11px 12px', borderRadius: '8px',
        border: '1.5px solid color-mix(in srgb, currentColor 52%, transparent)',
        background: 'color-mix(in srgb, currentColor 8%, transparent)',
      },
      riskTitle: { fontSize: '13px', fontWeight: 700 },
      riskBody: { fontSize: '12px', lineHeight: 1.55, margin: 0 },
      actions: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '4px' },
      button: {
        font: 'inherit', fontSize: '13px', padding: '5px 12px', borderRadius: '6px',
        cursor: 'pointer', color: 'inherit', background: 'transparent',
        border: '1px solid color-mix(in srgb, currentColor 32%, transparent)',
      },
      primary: {
        font: 'inherit', fontSize: '13px', padding: '5px 14px', borderRadius: '6px', cursor: 'pointer',
        color: 'inherit', background: 'color-mix(in srgb, currentColor 12%, transparent)',
        border: '1px solid color-mix(in srgb, currentColor 38%, transparent)',
      },
      note: { fontSize: '12px', opacity: 0.75, margin: 0 },
    }

    function ConfigPage(props) {
      const t = props.t || ((key) => key)
      const form = props.form
      const state = form && form.state ? form.state : null
      const live = state && state.value ? state.value : {}
      const liveTools = live.tools && typeof live.tools === 'object' ? live.tools : {}
      const effective = Object.fromEntries(TOOLS.map((tool) => [
        tool.name,
        typeof liveTools[tool.name] === 'boolean' ? liveTools[tool.name] : tool.defaultEnabled,
      ]))
      const liveKey = TOOLS.map(tool => `${effective[tool.name] ? 1 : 0}`).join('')
      const [draft, setDraft] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      const [pendingRisk, setPendingRisk] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const confirmRiskRef = React.useRef(null)
      React.useEffect(() => { setPendingRisk(null) }, [liveKey])
      React.useEffect(() => {
        if (pendingRisk && confirmRiskRef.current) confirmRiskRef.current.focus()
      }, [pendingRisk])

      if (props.view === 'summary') {
        const enabled = TOOLS.filter(tool => effective[tool.name]).length
        return h('span', null, `${t('summary')} (${enabled}/${TOOLS.length})`)
      }
      if (!state) return h('p', { style: styles.note }, t('unavailable'))

      const writable = state.writable !== false
      const view = draft || effective
      const isDirty = TOOLS.some(tool => Boolean(view[tool.name]) !== Boolean(effective[tool.name]))
      const defaultsView = Object.fromEntries(TOOLS.map(tool => [tool.name, tool.defaultEnabled]))
      const atDefaults = TOOLS.every(tool => Boolean(view[tool.name]) === tool.defaultEnabled)
      const toggle = (name) => {
        if (!writable || busy) return
        setNotice(null)
        setPendingRisk(null)
        setDraft({ ...view, [name]: !view[name] })
      }

      const performSave = async () => {
        setBusy(true)
        setNotice(null)
        setPendingRisk(null)
        try {
          const next = { ...liveTools }
          for (const tool of TOOLS) next[tool.name] = Boolean(view[tool.name])
          const accepted = await form.mutate([{ op: 'set', path: ['tools'], value: next }], state.revision)
          if (accepted === true) {
            setDraft(null)
            setNotice({ kind: 'status', text: t('saved') })
          } else {
            setNotice({ kind: 'alert', text: t('rejected') })
          }
        } catch (err) {
          setNotice({ kind: 'alert', text: String((err && err.message) || err) })
        } finally {
          setBusy(false)
        }
      }

      const submit = () => {
        if (!writable || busy || !isDirty) return
        const newlyEnabledRisk = TOOLS
          .filter(tool => !tool.defaultEnabled && view[tool.name] && !effective[tool.name])
          .map(tool => tool.name)
        if (newlyEnabledRisk.length > 0) {
          setNotice(null)
          setPendingRisk(newlyEnabledRisk)
          return
        }
        void performSave()
      }

      return h('div', { style: styles.wrap, 'aria-busy': busy },
        h('p', { style: styles.intro }, t('intro')),
        h('div', { style: styles.list }, TOOLS.map((tool) => {
          const checked = Boolean(view[tool.name])
          const hintId = `designcenter-tool-${tool.name}-hint`
          const stateId = `designcenter-tool-${tool.name}-state`
          const stateText = tool.defaultEnabled
            ? ''
            : checked
              ? t(effective[tool.name] ? 'riskOn' : 'riskPending')
              : t(effective[tool.name] ? 'riskOffPending' : 'defaultOff')
          const describedBy = tool.defaultEnabled ? hintId : `${hintId} ${stateId}`
          return h('label', { key: tool.name, style: { ...styles.row, opacity: busy ? 0.7 : 1 } },
            h('input', {
              type: 'checkbox', checked, disabled: !writable || busy,
              'aria-label': `${t(`tool.${tool.name}.label`)} (${tool.name})`,
              'aria-describedby': describedBy,
              onChange: () => toggle(tool.name), style: styles.checkbox,
            }),
            h('span', { style: styles.body },
              h('span', { style: styles.head },
                h('span', { style: styles.label }, t(`tool.${tool.name}.label`)),
                h('code', { style: styles.code }, tool.name),
                tool.defaultEnabled ? null : h('span', { id: stateId, style: styles.badgeOff }, stateText),
              ),
              h('span', { id: hintId, style: styles.hint }, t(`tool.${tool.name}.hint`)),
            ),
          )
        })),
        h('div', { style: styles.actions },
          h('button', { type: 'button', style: styles.primary, disabled: !writable || busy || !isDirty, onClick: submit }, t('save')),
          h('button', { type: 'button', style: styles.button, disabled: !writable || busy || !isDirty, onClick: () => { setDraft(null); setNotice(null); setPendingRisk(null) } }, t('discard')),
          h('button', { type: 'button', style: styles.button, disabled: !writable || busy || atDefaults, onClick: () => { setDraft({ ...defaultsView }); setNotice(null); setPendingRisk(null) } }, t('reset')),
        ),
        pendingRisk ? h('div', {
          role: 'alertdialog',
          'aria-labelledby': 'designcenter-risk-title',
          'aria-describedby': 'designcenter-risk-body',
          style: styles.riskBox,
        },
          h('strong', { id: 'designcenter-risk-title', style: styles.riskTitle }, t('riskTitle')),
          h('p', { id: 'designcenter-risk-body', style: styles.riskBody }, `${t('riskBody')} ${pendingRisk.join(', ')}`),
          h('div', { style: styles.actions },
            h('button', { ref: confirmRiskRef, type: 'button', style: styles.primary, disabled: busy, onClick: () => { void performSave() } }, t('riskConfirm')),
            h('button', { type: 'button', style: styles.button, disabled: busy, onClick: () => setPendingRisk(null) }, t('riskCancel')),
          ),
        ) : null,
        isDirty ? h('p', { style: styles.note }, t('dirty')) : null,
        !writable ? h('p', { style: styles.note }, t('notWritable')) : null,
        busy ? h('p', { role: 'status', 'aria-live': 'polite', style: styles.note }, t('saving')) : null,
        notice ? h('p', { role: notice.kind === 'alert' ? 'alert' : 'status', 'aria-live': notice.kind === 'alert' ? 'assertive' : 'polite', style: styles.note }, notice.text) : null,
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'designcenter-mcp: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: '@local/designcenter-mcp#designcenter-mcp',
          locale: NS,
        }, (props) => h(ConfigPage, { ...props, t: props.t || t })))
      },
    }
  },
})
