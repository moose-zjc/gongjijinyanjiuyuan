(function runHousingFundResearcher() {
  "use strict";

  const Calc = window.HousingFundCalculator;
  if (!Calc) {
    return;
  }

  const form = document.querySelector("#calc-form");
  const resultSection = document.querySelector("#result");
  const formError = document.querySelector("#form-error");
  const employerRateOutput = document.querySelector("#employer-rate-output");
  const employerRateHelp = document.querySelector("#employer-rate-help");
  const personalRateRow = document.querySelector("#personal-rate-row");
  const personalRateSelect = document.querySelector("#personal-rate");
  const partialCheckbox = document.querySelector("#is-partial-month");
  const partialFields = document.querySelector("#partial-fields");
  const newWorkerTiming = document.querySelector("#new-worker-timing");
  const secondMonthLabel = document.querySelector("#second-month-label");
  const workStartMonthInput = document.querySelector("#work-start-month");
  const transferPayMonthInput = document.querySelector("#transfer-pay-month");
  const shareButton = document.querySelector("#share-result");
  const editButton = document.querySelector("#edit-inputs");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const state = {
    employerRate: 5,
    rateUnknown: false,
    personalCustomized: false,
    submitted: false,
    lastResult: null,
    lastSummary: "",
  };

  const moneyDetailed = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const moneyCompact = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  function yuan(cents) {
    return cents / 100;
  }

  function formatDetailed(cents) {
    return `¥${moneyDetailed.format(yuan(cents))}`;
  }

  function formatCompact(cents) {
    return `¥${moneyCompact.format(yuan(cents))}`;
  }

  function formatWholeYuan(cents) {
    return `¥${moneyCompact.format(Math.round(cents / 100))}`;
  }

  function formatFrom(cents, rateUnknown) {
    return `${formatDetailed(cents)}${rateUnknown ? " 起" : ""}`;
  }

  function text(selector, value) {
    const element = document.querySelector(selector);
    if (element) {
      element.textContent = value;
    }
  }

  function parseYuanToCents(rawValue) {
    const cleaned = String(rawValue || "")
      .trim()
      .replace(/[,，\s]/g, "");

    if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
      return null;
    }

    const [whole, fraction = ""] = cleaned.split(".");
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));

    if (!Number.isSafeInteger(cents) || cents > 100000000000) {
      return null;
    }

    return cents;
  }

  function selectedValue(name) {
    const selected = form.querySelector(`input[name="${name}"]:checked`);
    return selected ? selected.value : "";
  }

  function setScenarioUI() {
    const scenario = selectedValue("scenario");
    document.querySelectorAll("[data-scenario]").forEach((section) => {
      section.hidden = section.dataset.scenario !== scenario;
    });
  }

  function updateNewWorkerTiming() {
    if (!workStartMonthInput.value) {
      return;
    }

    const startMonth = Calc.addMonths(workStartMonthInput.value, 1);
    newWorkerTiming.textContent = `${Calc.monthLabel(workStartMonthInput.value)}不缴，从${Calc.monthLabel(startMonth)}开始缴存。`;
    secondMonthLabel.textContent = `参加工作第二个月的工资（${Calc.monthLabel(startMonth)}）`;
  }

  function updatePartialFields() {
    partialFields.hidden = !partialCheckbox.checked;
  }

  function rebuildPersonalRates(preferredRate) {
    const employerRate = state.employerRate;
    personalRateSelect.replaceChildren();

    for (let rate = employerRate; rate <= Calc.RULES.employerMaxRate; rate += 1) {
      const option = document.createElement("option");
      option.value = String(rate);
      option.textContent = `${rate}%${rate === employerRate ? "（与单位一致）" : "（自愿提高）"}`;
      personalRateSelect.append(option);
    }

    const allowedRate = Math.max(employerRate, Math.min(preferredRate, Calc.RULES.employerMaxRate));
    personalRateSelect.value = String(allowedRate);
  }

  function handleRateChange(target) {
    if (target.name === "employerRate") {
      if (target.value === "unknown") {
        state.rateUnknown = true;
        state.personalCustomized = false;
        employerRateOutput.textContent = "未知";
        employerRateOutput.classList.add("is-unknown");
        employerRateHelp.textContent = "先按最低 5% 算出公司每月“多少元起”，最高金额单独注明。";
        personalRateRow.hidden = true;
        return;
      }

      const previousEmployerRate = state.employerRate;
      const previousPersonalRate = Number(personalRateSelect.value) || previousEmployerRate;
      const nextEmployerRate = Number(target.value);

      if (state.rateUnknown) {
        state.rateUnknown = false;
        state.personalCustomized = false;
        personalRateRow.hidden = false;
      }

      state.employerRate = nextEmployerRate;
      employerRateOutput.textContent = `${nextEmployerRate}%`;
      employerRateOutput.classList.remove("is-unknown");
      employerRateHelp.textContent = "单位可在 5%—12% 中选择。先按最低的 5% 看。";

      const nextPersonalRate = state.personalCustomized
        ? Math.max(previousPersonalRate, nextEmployerRate)
        : nextEmployerRate;
      rebuildPersonalRates(nextPersonalRate);
    }

    if (target.name === "personalRate" && !state.rateUnknown) {
      state.personalCustomized = Number(target.value) !== state.employerRate;
    }
  }

  function showError(message, focusTarget) {
    formError.textContent = message;
    formError.hidden = false;
    if (focusTarget) {
      focusTarget.focus();
      focusTarget.scrollIntoView({
        behavior: reduceMotion.matches ? "auto" : "smooth",
        block: "center",
      });
    }
  }

  function clearError() {
    formError.hidden = true;
    formError.textContent = "";
  }

  function readForm() {
    const scenario = selectedValue("scenario");
    const rateUnknown = selectedValue("employerRate") === "unknown";
    const employerRate = rateUnknown ? Calc.RULES.employerMinRate : Number(selectedValue("employerRate"));
    const personalRate = rateUnknown ? Calc.RULES.employerMinRate : Number(personalRateSelect.value);
    const common = { scenario, employerRate, personalRate, rateUnknown };

    if (scenario === "ongoing") {
      const salaryInput = document.querySelector("#ongoing-salary");
      const annualSalaryCents = parseYuanToCents(salaryInput.value);
      if (!annualSalaryCents) {
        throw {
          message: salaryInput.value.trim()
            ? "工资总额格式不正确，请输入大于 0 的金额，最多保留两位小数。"
            : "请输入 2025 年税前工资总额。",
          focusTarget: salaryInput,
        };
      }

      return {
        ...common,
        annualSalaryCents,
        payMonths: Number(document.querySelector("#ongoing-months").value),
      };
    }

    if (scenario === "new_worker") {
      const salaryInput = document.querySelector("#second-month-salary");
      const secondMonthSalaryCents = parseYuanToCents(salaryInput.value);
      if (!workStartMonthInput.value) {
        throw { message: "请选择第一次参加工作的月份。", focusTarget: workStartMonthInput };
      }
      if (!secondMonthSalaryCents) {
        throw {
          message: salaryInput.value.trim()
            ? "第二个月工资金额格式不正确，请检查后重试。"
            : `请输入${secondMonthLabel.textContent.replace("参加工作第二个月的工资", "").replace(/[（）]/g, "") || "第二个月"}的工资金额。`,
          focusTarget: salaryInput,
        };
      }

      return {
        ...common,
        workStartMonth: workStartMonthInput.value,
        secondMonthSalaryCents,
      };
    }

    const salaryInput = document.querySelector("#transfer-salary");
    const transferSalaryCents = parseYuanToCents(salaryInput.value);
    if (!transferPayMonthInput.value) {
      throw { message: "请选择新单位首次发薪月份。", focusTarget: transferPayMonthInput };
    }
    if (!transferSalaryCents) {
      throw {
        message: salaryInput.value.trim()
          ? "首次发薪的工资金额格式不正确，请检查后重试。"
          : "请输入新单位首次发薪的工资金额。",
        focusTarget: salaryInput,
      };
    }

    let paidWorkDays = null;
    if (partialCheckbox.checked) {
      const daysInput = document.querySelector("#paid-work-days");
      const parsedDays = Number(daysInput.value);
      if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 31) {
        throw {
          message: "请输入 1—31 之间的实际计薪工作日。",
          focusTarget: daysInput,
        };
      }
      paidWorkDays = parsedDays;
    }

    return {
      ...common,
      transferPayMonth: transferPayMonthInput.value,
      transferSalaryCents,
      isPartialMonth: partialCheckbox.checked,
      paidWorkDays,
    };
  }

  function floorExplanation(result) {
    if (result.scenario === "ongoing") {
      return "继续在职人员按正常年度调整口径，当前下限为 ¥2,520。";
    }

    if (result.floorCents === Calc.RULES.newEntrantFloorFromSeptemberCents) {
      return "自 2026 年 9 月起首次缴存的新参加工作、新调入职工，基数下限为 ¥2,700。";
    }

    return "在 2026 年 9 月前开始缴存的新参加工作、新调入职工，本次适用基数下限 ¥2,520。";
  }

  function rawStepCopy(result) {
    const derivation = result.rawDerivation;

    if (derivation.type === "annual_average") {
      return {
        note: `${formatDetailed(derivation.annualSalaryCents)} ÷ ${derivation.payMonths} 个实际发薪月份`,
      };
    }

    if (derivation.type === "second_month_salary") {
      return {
        note: `采用开始缴存当月，即 ${Calc.monthLabel(derivation.secondMonth)} 的工资。${Calc.monthLabel(derivation.workStartMonth)}为参加工作首月，不缴存。`,
      };
    }

    if (derivation.type === "partial_month_transfer") {
      return {
        note: `${formatDetailed(derivation.transferSalaryCents)} ÷ ${derivation.paidWorkDays} 个实际计薪工作日 × 21.75 天，折算为全月核定工资。`,
      };
    }

    return {
      note: `采用新单位 ${Calc.monthLabel(derivation.transferPayMonth)} 发放工资当月的工资，从该月起缴存。`,
    };
  }

  function limitCopy(result) {
    if (result.limitState === "below_floor") {
      return `原始月工资基数低于下限 ${formatWholeYuan(result.floorCents)}，按月缴存基数下限计算。`;
    }
    if (result.limitState === "above_cap") {
      return `原始月工资基数高于上限 ${formatWholeYuan(result.upperBaseCents)}，超过部分不计入本次测算基数。`;
    }
    return `原始基数处于 ${formatWholeYuan(result.floorCents)}—${formatWholeYuan(result.upperBaseCents)} 之间，不作上下限修正。`;
  }

  function rulesFor(result) {
    const sharedRateRules = result.rateUnknown
      ? [
          "你还不清楚单位的实际缴存比例，因此先按现行最低 5%、个人与单位一致测算“多少元起”。公司最高可按 12% 缴存，最高月缴存额只在主结果下方单独注明。",
          "个人可以自愿选择高于单位的比例，高出部分由个人承担。金额按缴存基数 × 缴存比例计算，当前测试版逐项计算到分。",
        ]
      : [
          `你选择的单位缴存比例为 ${result.employerRate}%，个人缴存比例为 ${result.personalRate}%。个人比例可以高于单位，但调高部分由个人承担，不会增加公司缴存额。`,
          "金额按缴存基数 × 缴存比例计算，当前测试版逐项计算到分，并按所选比例在整个公积金年度保持不变估算。",
        ];

    if (result.scenario === "ongoing") {
      return [
        "继续在职人员参加 2026 年正常年度调整：用本人 2025 年实际发薪月份的工资总额，除以实际发薪月份数。",
        "新基数从 2026 年 7 月起适用，当前测算覆盖 2026 年 7 月至 2027 年 6 月。",
        floorExplanation(result),
        ...sharedRateRules,
      ];
    }

    if (result.scenario === "new_worker") {
      return [
        "第一次参加工作的职工从参加工作第二个月起缴存，缴存基数采用开始缴存当月的工资，不采用预计年薪除以 12。",
        "2026 年新参加工作的职工不参加 2026 年 7 月的正常基数调整，初始基数继续执行至 2027 年 6 月 30 日。",
        floorExplanation(result),
        ...sharedRateRules,
      ];
    }

    return [
      "新调入职工从新单位发放工资当月起缴存，初始基数采用新单位首次发薪当月的工资，不直接沿用原单位基数。",
      "首月工作不满整月的，可先按实际计薪工作日折算日工资，再乘以 21.75 天核算全月核定工资。",
      "2026 年新调入的职工不参加 2026 年 7 月的正常基数调整，初始基数继续执行至 2027 年 6 月 30 日。",
      floorExplanation(result),
      ...sharedRateRules,
    ];
  }

  function buildSummary(result) {
    const scenarioNames = {
      ongoing: "继续在职，2026 年正常年度调整",
      new_worker: "新参加工作",
      transfer: "新调入",
    };
    const firstMonth = result.contributionMonths[0];
    const lastMonth = result.contributionMonths[result.contributionMonths.length - 1];
    const period =
      result.monthCount === 12
        ? "2026年7月—2027年6月"
        : `${Calc.monthLabel(firstMonth)}—${Calc.monthLabel(lastMonth)}`;
    const rateDescription = result.rateUnknown
      ? "单位比例：未知（先按最低 5% 测算；公司最高比例为 12%）"
      : `单位比例：${result.employerRate}%；个人比例：${result.personalRate}%`;

    return [
      "公积金研究员｜深圳公积金应缴测算（测试版）",
      `情形：${scenarioNames[result.scenario]}`,
      rateDescription,
      `缴存基数：${formatDetailed(result.baseCents)}/月`,
      `公司每月：${formatFrom(result.companyMonthlyCents, result.rateUnknown)}${result.rateUnknown ? `（最高可达 ${formatDetailed(result.maximumCompanyMonthlyCents)}/月）` : ""}`,
      `个人每月：${formatFrom(result.personalMonthlyCents, result.rateUnknown)}`,
      `每月进入账户：${formatFrom(result.accountMonthlyCents, result.rateUnknown)}`,
      `本公积金年度合计（${period}，共 ${result.monthCount} 个月）：公司 ${formatFrom(result.totals.companyCents, result.rateUnknown)}，个人 ${formatFrom(result.totals.personalCents, result.rateUnknown)}，账户 ${formatFrom(result.totals.accountCents, result.rateUnknown)}。`,
      "规则核对至 2026-12-27。结果仅为独立第三方测算参考，实际缴存以单位申报及实际缴存记录为准。",
    ].join("\n");
  }

  function renderResult(result) {
    state.lastResult = result;
    state.lastSummary = buildSummary(result);
    resultSection.hidden = false;
    resultSection.setAttribute("tabindex", "-1");

    const scenarioNames = {
      ongoing: "继续在职",
      new_worker: "新参加工作",
      transfer: "新调入",
    };
    const firstMonth = result.contributionMonths[0];
    const lastMonth = result.contributionMonths[result.contributionMonths.length - 1];

    text("#result-title", `${scenarioNames[result.scenario]} · 公司每月应缴`);
    text(
      "#result-context",
      result.monthCount === 12
        ? `2026年7月—2027年6月 · ${result.rateUnknown ? "按最低比例测算" : "按所选比例测算"}`
        : `${Calc.monthLabel(firstMonth)}—${Calc.monthLabel(lastMonth)} · 共 ${result.monthCount} 个月`,
    );

    text(
      "#company-amount-label",
      result.rateUnknown
        ? "不知道单位比例 · 先看法定最低"
        : result.employerRate === Calc.RULES.employerMinRate
        ? `按法定最低单位比例 ${result.employerRate}% 测算`
        : `按你选择的单位比例 ${result.employerRate}% 测算`,
    );
    text("#company-monthly", moneyCompact.format(yuan(result.companyMonthlyCents)));
    text("#company-amount-suffix", result.rateUnknown ? "起 / 月" : "/ 月");

    if (result.rateUnknown) {
      text(
        "#company-amount-note",
        `最高可达 ${formatCompact(result.maximumCompanyMonthlyCents)}/月（按单位比例 12%）`,
      );
    } else if (result.employerRate === Calc.RULES.employerMinRate) {
      text(
        "#company-amount-note",
        result.scenario === "ongoing"
          ? "这是普通情形下，公司按最低 5% 缴存时每月应缴的金额。"
          : "这是按法定最低 5% 比例测算的单位月缴存额。",
      );
    } else {
      const difference = result.companyMonthlyCents - result.minimumCompanyMonthlyCents;
      text(
        "#company-amount-note",
        `若公司按最低 5%，每月为 ${formatCompact(result.minimumCompanyMonthlyCents)}；当前比例使公司每月多缴 ${formatCompact(difference)}。`,
      );
    }

    text("#line-company", formatFrom(result.companyMonthlyCents, result.rateUnknown));
    text("#line-personal", formatFrom(result.personalMonthlyCents, result.rateUnknown));
    text("#line-total", formatFrom(result.accountMonthlyCents, result.rateUnknown));

    text("#period-label", "本公积金年度合计");
    text(
      "#period-months",
      `${Calc.monthLabel(firstMonth)}—${Calc.monthLabel(lastMonth)} · 共 ${result.monthCount} 个月`,
    );
    text("#year-company", formatFrom(result.totals.companyCents, result.rateUnknown));
    text("#year-personal", formatFrom(result.totals.personalCents, result.rateUnknown));
    text("#year-total", formatFrom(result.totals.accountCents, result.rateUnknown));

    const rawCopy = rawStepCopy(result);
    text("#step-raw", `${formatDetailed(result.rawBaseCents)} / 月`);
    text("#step-raw-note", rawCopy.note);
    text("#step-clamp", `${formatDetailed(result.baseCents)} / 月`);
    text("#step-clamp-note", limitCopy(result));
    text(
      "#step-formula",
      `${formatDetailed(result.baseCents)} × ${result.employerRate}% = ${formatDetailed(result.companyMonthlyCents)}`,
    );
    text(
      "#step-formula-note",
      result.rateUnknown
        ? `先按最低 5% 测算；若单位按最高 12%，公司每月为 ${formatDetailed(result.maximumCompanyMonthlyCents)}。`
        : result.employerRate === Calc.RULES.employerMinRate
        ? "当前按法定最低单位比例测算。公司实际选择的合法比例可能更高。"
        : "当前按你选择的单位比例测算；公司缴存额不随个人比例提高。",
    );

    const ruleList = document.querySelector("#rule-points");
    ruleList.replaceChildren();
    rulesFor(result).forEach((rule) => {
      const item = document.createElement("li");
      item.textContent = rule;
      ruleList.append(item);
    });
  }

  function calculateSilently() {
    try {
      return Calc.calculate(readForm());
    } catch (error) {
      if (error && error.message) {
        return null;
      }
      throw error;
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    clearError();

    let result;
    try {
      result = Calc.calculate(readForm());
    } catch (error) {
      const hasSpecificMessage = error && typeof error.message === "string" && error.message;
      const message = hasSpecificMessage ? error.message : "请检查输入信息后重试。";
      showError(message, hasSpecificMessage ? error.focusTarget : null);
      return;
    }

    state.submitted = true;
    renderResult(result);

    window.requestAnimationFrame(() => {
      resultSection.scrollIntoView({
        behavior: reduceMotion.matches ? "auto" : "smooth",
        block: "start",
      });
      resultSection.focus({ preventScroll: true });
    });
  }

  function handleFormChange(event) {
    const target = event.target;

    if (target.name === "employerRate" || target.name === "personalRate") {
      handleRateChange(target);
    }

    if (target.name === "scenario") {
      setScenarioUI();
    }

    if (target.id === "is-partial-month") {
      updatePartialFields();
    }

    if (target.id === "work-start-month") {
      updateNewWorkerTiming();
    }

    if (!state.submitted) {
      return;
    }

    const nextResult = calculateSilently();
    if (nextResult) {
      clearError();
      renderResult(nextResult);
    } else {
      state.submitted = false;
      resultSection.hidden = true;
      clearError();
    }
  }

  async function copySummary() {
    if (!state.lastSummary) {
      return;
    }

    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(state.lastSummary);
        copied = true;
      }
    } catch (error) {
      copied = false;
    }

    if (!copied) {
      const textarea = document.createElement("textarea");
      textarea.value = state.lastSummary;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.append(textarea);
      textarea.select();
      copied = document.execCommand("copy");
      textarea.remove();
    }

    const originalLabel = shareButton.textContent;
    shareButton.textContent = copied ? "已复制测算摘要" : "复制失败，请手动截图";
    window.setTimeout(() => {
      shareButton.textContent = originalLabel;
    }, 1800);
  }

  function editInputs() {
    document.querySelector("#calculator").scrollIntoView({
      behavior: reduceMotion.matches ? "auto" : "smooth",
      block: "start",
    });

    const scenario = selectedValue("scenario");
    const focusMap = {
      ongoing: "#ongoing-salary",
      new_worker: "#second-month-salary",
      transfer: "#transfer-salary",
    };
    window.setTimeout(() => document.querySelector(focusMap[scenario]).focus({ preventScroll: true }), 350);
  }

  form.addEventListener("submit", handleSubmit);
  form.addEventListener("change", handleFormChange);
  shareButton.addEventListener("click", copySummary);
  editButton.addEventListener("click", editInputs);

  setScenarioUI();
  updateNewWorkerTiming();
  updatePartialFields();
  rebuildPersonalRates(state.employerRate);
})();
