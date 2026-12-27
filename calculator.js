(function attachHousingFundCalculator(root, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.HousingFundCalculator = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createCalculator() {
  "use strict";

  const RULES = Object.freeze({
    policyYear: 2026,
    wageYear: 2025,
    fundYearStart: "2026-07",
    fundYearEnd: "2027-06",
    upperBaseCents: 4847100,
    standardFloorCents: 252000,
    newEntrantFloorBeforeSeptemberCents: 252000,
    newEntrantFloorFromSeptemberCents: 270000,
    newEntrantFloorChangeMonth: "2026-09",
    employerMinRate: 5,
    employerMaxRate: 12,
    monthConversionDays: 21.75,
    rounding: "cent",
    verifiedOn: "2026-12-27",
  });

  function roundPositive(value) {
    return Math.floor(value + 0.5 + 1e-9);
  }

  function monthIndex(monthKey) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey));
    if (!match) {
      throw new RangeError("月份格式应为 YYYY-MM");
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) {
      throw new RangeError("月份超出有效范围");
    }

    return year * 12 + month - 1;
  }

  function monthFromIndex(index) {
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    return `${year}-${String(month).padStart(2, "0")}`;
  }

  function addMonths(monthKey, amount) {
    return monthFromIndex(monthIndex(monthKey) + amount);
  }

  function monthLabel(monthKey) {
    const [year, month] = monthKey.split("-");
    return `${year}年${Number(month)}月`;
  }

  function listMonths(startMonth, endMonth) {
    const start = monthIndex(startMonth);
    const end = monthIndex(endMonth);
    const months = [];

    for (let current = start; current <= end; current += 1) {
      months.push(monthFromIndex(current));
    }

    return months;
  }

  function assertPositiveCents(value, label) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new RangeError(`${label}必须大于 0`);
    }
  }

  function assertRate(value, label) {
    if (
      !Number.isInteger(value) ||
      value < RULES.employerMinRate ||
      value > RULES.employerMaxRate
    ) {
      throw new RangeError(`${label}必须在 ${RULES.employerMinRate}%—${RULES.employerMaxRate}% 之间`);
    }
  }

  function validateRates(employerRate, personalRate) {
    assertRate(employerRate, "单位缴存比例");
    assertRate(personalRate, "个人缴存比例");

    if (personalRate < employerRate) {
      throw new RangeError("个人缴存比例不能低于单位缴存比例");
    }
  }

  function calculate(options) {
    const {
      scenario = "ongoing",
      annualSalaryCents,
      payMonths = 12,
      workStartMonth,
      secondMonthSalaryCents,
      transferPayMonth,
      transferSalaryCents,
      isPartialMonth = false,
      paidWorkDays,
      employerRate,
      personalRate,
      rateUnknown = false,
    } = options || {};

    validateRates(employerRate, personalRate);

    let rawBaseCents;
    let startMonth;
    let floorCents;
    let rawDerivation;

    if (scenario === "ongoing") {
      assertPositiveCents(annualSalaryCents, "上年度工资总额");

      if (!Number.isInteger(payMonths) || payMonths < 1 || payMonths > 12) {
        throw new RangeError("实际发薪月份必须在 1—12 个月之间");
      }

      rawBaseCents = roundPositive(annualSalaryCents / payMonths);
      startMonth = RULES.fundYearStart;
      floorCents = RULES.standardFloorCents;
      rawDerivation = {
        type: "annual_average",
        annualSalaryCents,
        payMonths,
      };
    } else if (scenario === "new_worker") {
      const startIndex = monthIndex(workStartMonth);
      const earliest = monthIndex(`${RULES.policyYear}-01`);
      const latest = monthIndex(`${RULES.policyYear}-12`);

      if (startIndex < earliest || startIndex > latest) {
        throw new RangeError(`参加工作月份应在 ${RULES.policyYear} 年内`);
      }

      assertPositiveCents(secondMonthSalaryCents, "参加工作第二个月的工资");

      startMonth = addMonths(workStartMonth, 1);
      rawBaseCents = secondMonthSalaryCents;
      const isChangedFloorPeriod =
        monthIndex(startMonth) >= monthIndex(RULES.newEntrantFloorChangeMonth);
      floorCents = isChangedFloorPeriod
        ? RULES.newEntrantFloorFromSeptemberCents
        : RULES.newEntrantFloorBeforeSeptemberCents;
      rawDerivation = {
        type: "second_month_salary",
        workStartMonth,
        secondMonth: startMonth,
        secondMonthSalaryCents,
      };
    } else if (scenario === "transfer") {
      const startIndex = monthIndex(transferPayMonth);
      const earliest = monthIndex(`${RULES.policyYear}-01`);
      const latest = monthIndex(`${RULES.policyYear}-12`);

      if (startIndex < earliest || startIndex > latest) {
        throw new RangeError(`新单位首次发薪月份应在 ${RULES.policyYear} 年内`);
      }

      assertPositiveCents(transferSalaryCents, "新单位首次发薪的工资");
      startMonth = transferPayMonth;

      if (isPartialMonth) {
        if (!Number.isInteger(paidWorkDays) || paidWorkDays < 1 || paidWorkDays > 31) {
          throw new RangeError("实际计薪工作日应在 1—31 天之间");
        }

        // 21.75 = 87 / 4，使用整数运算后四舍五入到分。
        rawBaseCents = roundPositive((transferSalaryCents * 87) / (4 * paidWorkDays));
      } else {
        rawBaseCents = transferSalaryCents;
      }

      const isChangedFloorPeriod =
        monthIndex(startMonth) >= monthIndex(RULES.newEntrantFloorChangeMonth);
      floorCents = isChangedFloorPeriod
        ? RULES.newEntrantFloorFromSeptemberCents
        : RULES.newEntrantFloorBeforeSeptemberCents;
      rawDerivation = {
        type: isPartialMonth ? "partial_month_transfer" : "transfer_month_salary",
        transferPayMonth,
        transferSalaryCents,
        isPartialMonth,
        paidWorkDays: isPartialMonth ? paidWorkDays : null,
      };
    } else {
      throw new RangeError("未知的员工情形");
    }

    let baseCents = rawBaseCents;
    let limitState = "within";

    if (rawBaseCents < floorCents) {
      baseCents = floorCents;
      limitState = "below_floor";
    } else if (rawBaseCents > RULES.upperBaseCents) {
      baseCents = RULES.upperBaseCents;
      limitState = "above_cap";
    }

    const companyMonthlyCents = roundPositive((baseCents * employerRate) / 100);
    const personalMonthlyCents = roundPositive((baseCents * personalRate) / 100);
    const accountMonthlyCents = companyMonthlyCents + personalMonthlyCents;
    const minimumCompanyMonthlyCents = roundPositive(
      (baseCents * RULES.employerMinRate) / 100,
    );
    const maximumCompanyMonthlyCents = roundPositive(
      (baseCents * RULES.employerMaxRate) / 100,
    );

    const firstContributionInFundYear =
      monthIndex(startMonth) > monthIndex(RULES.fundYearStart)
        ? startMonth
        : RULES.fundYearStart;
    const contributionMonths = listMonths(firstContributionInFundYear, RULES.fundYearEnd);
    const monthCount = contributionMonths.length;

    return {
      rules: RULES,
      scenario,
      startMonth,
      firstContributionInFundYear,
      contributionMonths,
      monthCount,
      employerRate,
      personalRate,
      rateUnknown: Boolean(rateUnknown),
      rawBaseCents,
      floorCents,
      upperBaseCents: RULES.upperBaseCents,
      baseCents,
      limitState,
      rawDerivation,
      companyMonthlyCents,
      personalMonthlyCents,
      accountMonthlyCents,
      minimumCompanyMonthlyCents,
      maximumCompanyMonthlyCents,
      totals: {
        companyCents: companyMonthlyCents * monthCount,
        personalCents: personalMonthlyCents * monthCount,
        accountCents: accountMonthlyCents * monthCount,
      },
    };
  }

  return Object.freeze({
    RULES,
    calculate,
    addMonths,
    monthLabel,
    listMonths,
  });
});
