const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({ locale: "ru-RU" });
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(process.argv[2]);
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const login = async (name) => {
      await p.locator("#Login").fill(name);
      await p.locator("#Password").fill("test-pass-12345");
      await p.locator("button[type=submit]").click();
      await p.getByText("Планирование").first().waitFor();
    };
    await login("office");
    await button("Обучение");
    await button("Пройти обучение");
    const next = p.getByRole("button", {
      name: "Следующий раздел",
      exact: true,
    });
    assert.equal(await next.isEnabled(), true);
    assert.equal(await p.locator(".training fieldset").count(), 0);
    await next.click();
    await p.getByRole("heading", { name: "Подготовка справочников" }).waitFor();
    await button("Открыть «Группы»");
    await p.getByRole("heading", { name: "Группы" }).waitFor();
    await button("Обучение");
    await button("Продолжить обучение");
    await p.getByRole("heading", { name: "Подготовка справочников" }).waitFor();
    for (let i = 1; i < 7; i++) await next.click();
    await button("Завершить обучение");
    await p.getByRole("heading", { name: "Обучение пройдено" }).waitFor();
    await button("Пройти обучение заново");
    await p.getByRole("heading", { name: "Знакомство с программой" }).waitFor();
    assert.equal(
      await p.locator(".training progress").getAttribute("value"),
      "0",
    );
    await button("Группы");
    await button("Добавить");
    await p.locator("#Number").fill("4");
    await p.locator("#Letter").fill("А");
    await p.locator("#Specialty").selectOption({ index: 1 });
    await p.locator("#Size").fill("23");
    await p
      .locator("input[readonly]")
      .filter({ visible: true })
      .last()
      .waitFor();
    assert.equal(
      await p
        .locator('dialog input[placeholder="Выберите курс и специальность"]')
        .inputValue(),
      "4а-090207",
    );
    await button("Сохранить");
    await p.getByText("4а-090207", { exact: true }).first().waitFor();
    await button("Преподаватели");
    await button("Добавить");
    await p.locator("#Name").fill("Проверка интерфейса");
    await button("Сохранить");
    await p.getByText("Проверка интерфейса").first().waitFor();
    await button("Учебные планы");
    await button("Расписание");
    await p.locator("input[type=date]").fill("2026-12-21");
    await p.locator(".subject-link").first().waitFor();
    assert.equal(
      await p.locator(".sheet tbody td").first().innerText(),
      "«Новое название»",
    );
    assert.equal(await p.locator(".sheet thead th[scope=col]").count(), 6);
    await button("Фильтры");
    await p.getByLabel("Все курсы").selectOption({ index: 1 });
    await button("Сбросить фильтры");
    await button("Фильтры");
    await p.locator(".dropdown summary").click();
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      button("CSV за день"),
    ]);
    assert.match(download.suggestedFilename(), /^Расписание-.*\.csv$/);
    const sheetLayout = () =>
      p
        .locator(".sheet tr")
        .evaluateAll((rows) =>
          rows.map((row) =>
            Array.from(
              row.cells,
              (cell) => (cell.querySelector(".subject-link") || cell).innerText,
            ),
          ),
        );
    const screenRows = await sheetLayout();
    assert.match(screenRows[0][0], /РАСПИСАНИЕ УЧЕБНЫХ ЗАНЯТИЙ/);
    assert.deepEqual(screenRows[1], [
      "Специальность",
      "Группа",
      "№ пары",
      "Наименование дисциплины",
      "Преподаватель",
      "Аудитория",
    ]);
    assert.ok(screenRows.slice(2).every((row) => row.length === 6));
    const done = p.locator(".sheet .done-text").first();
    assert.ok(await done.isVisible());
    await p.emulateMedia({ media: "print" });
    assert.equal(await done.isVisible(), false);
    assert.equal(await p.locator("aside").isVisible(), false);
    assert.equal(await p.locator(".sheet table").isVisible(), true);
    assert.deepEqual(await sheetLayout(), screenRows);
    await p.emulateMedia({ media: "screen" });
    await p.setViewportSize({ width: 360, height: 800 });
    assert.deepEqual(await sheetLayout(), screenRows);
    assert.ok(
      await p
        .locator(".sheet")
        .evaluate(
          (el) =>
            el.scrollWidth > el.clientWidth &&
            getComputedStyle(el).overflowX === "auto",
        ),
    );
    assert.equal(await p.locator("body").evaluate((el) => el.scrollWidth), 360);
    await button("Меню");
    await button("Учебные планы");
    assert.equal(
      await p
        .locator(".records")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
    await button("Меню");
    await button("Расписание");
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.locator(".subject-link").first().click();
    await p.locator("article").first().waitFor();
    await p.keyboard.press("Escape");
    await button("Вся неделя");
    const dayIds = await p
      .locator("section[id^=day-]")
      .evaluateAll((nodes) => nodes.map((n) => n.id));
    assert.deepEqual(
      dayIds,
      Array.from({ length: 6 }, (_, i) => "day-" + i),
    );
    assert.equal(
      await p
        .locator(".lesson-row")
        .evaluateAll((rows) => new Set(rows.map((r) => r.dataset.lesson)).size),
      19,
    );
    await p.emulateMedia({ media: "print" });
    assert.equal(
      await p
        .locator(".sheet")
        .nth(1)
        .evaluate((el) => getComputedStyle(el).breakBefore),
      "page",
    );
    await p.emulateMedia({ media: "screen" });
    await p.locator(".sheet .subject-link").first().click();
    await p.getByRole("dialog", { name: "Занятие" }).waitFor();
    await p.keyboard.press("Escape");
    await button("Добавить пару");
    const day = p.locator("dialog #Day");
    const slot = p.locator("dialog #Slot");
    await day.selectOption("3");
    await slot.selectOption("4");
    await day.selectOption("4");
    assert.equal(await slot.inputValue(), "");
    assert.deepEqual(
      await slot
        .locator('option:not([value=""])')
        .evaluateAll((options) => options.map((option) => option.value)),
      ["1", "2", "3"],
    );
    await slot.selectOption("3");
    await day.selectOption("3");
    assert.equal(await slot.inputValue(), "3");
    assert.equal(await slot.locator('option[value="5"]').count(), 1);
    await p.keyboard.press("Escape");
    await p.setViewportSize({ width: 1280, height: 440 });
    const main = p.locator("main");
    const sidebar = p.locator("aside");
    const mainBox = await main.boundingBox();
    const sidebarBox = await sidebar.boundingBox();
    await p.mouse.move(mainBox.x + mainBox.width - 24, mainBox.y + 10);
    await p.mouse.wheel(0, 240);
    await p.waitForFunction(() => document.querySelector("main").scrollTop > 0);
    const mainScroll = await main.evaluate((el) => el.scrollTop);
    assert.equal(await sidebar.evaluate((el) => el.scrollTop), 0);
    await p.mouse.move(sidebarBox.x + 30, sidebarBox.y + 35);
    await p.mouse.wheel(0, 240);
    await p.waitForFunction(
      () => document.querySelector("aside").scrollTop > 0,
    );
    assert.equal(await main.evaluate((el) => el.scrollTop), mainScroll);
    assert.equal(await p.evaluate(() => window.scrollY), 0);
    await button("Журнал занятий");
    assert.equal(await main.evaluate((el) => el.scrollTop), 0);
    await p.getByText("Проведено", { exact: true }).first().waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(await p.locator("body").evaluate((el) => el.scrollWidth), 390);
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.locator("input[type=date]").fill("2020-01-06");
    const startBatch = p.getByRole("button", {
      name: "Подтвердить проведённые пары за день",
    });
    await startBatch.click();
    const batch = p.getByRole("dialog", { name: "Подтвердить пары за день" });
    assert.equal(await batch.getByRole("checkbox").count(), 3);
    await batch.getByRole("checkbox").first().uncheck();
    await batch.getByText("Выбрано: 2 из 3").waitFor();
    await batch
      .getByRole("button", { name: "Подтвердить выбранные пары" })
      .click();
    await p
      .getByRole("status")
      .filter({ hasText: "Пары за день подтверждены" })
      .waitFor();
    await startBatch.click();
    assert.equal(await batch.getByRole("checkbox").count(), 1);
    await batch.getByRole("button", { name: "Отмена" }).click();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
