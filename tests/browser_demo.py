"""Run against local API and Vite app with Python playwright + Chromium installed.
Use an empty disposable database. Never run against live systems."""
import os
import time
from playwright.sync_api import sync_playwright, expect

URL=os.getenv("RESCUE360_TEST_URL", "http://127.0.0.1:5173")
with sync_playwright() as pw:
    browser=pw.chromium.launch(**({"executable_path": os.environ["CHROMIUM_PATH"]} if "CHROMIUM_PATH" in os.environ else {}))
    context=browser.new_context(viewport={"width":1280,"height":900})
    rider=context.new_page()
    errors=[]
    rider.on("pageerror", lambda error:errors.append(str(error)))
    rider.goto(URL)
    expect(rider.get_by_text("Demo server connected",exact=True)).to_be_visible()
    before=rider.request.get(URL+"/api/incidents").json()
    rider.get_by_label("Sensor scenario").select_option("normal")
    rider.get_by_role("button",name="Run scenario").click()
    expect(rider.get_by_text("No suspected impact detected in this simulated trace.")).to_be_visible()
    rider.get_by_label("Sensor scenario").select_option("pothole")
    rider.get_by_role("button",name="Run scenario").click()
    expect(rider.get_by_text("No suspected impact detected in this simulated trace.")).to_be_visible()
    rider.get_by_label("Sensor scenario").select_option("impact")
    rider.get_by_role("button",name="Run scenario").click()
    expect(rider.get_by_text("Suspected impact detected in a fictional sensor trace.")).to_be_visible()
    rider.get_by_role("button",name="Cancel alert").click()
    expect(rider.get_by_text("False alarm cancelled. No incident was created.")).to_be_visible()
    assert rider.request.get(URL+"/api/incidents").json()==before
    rider.get_by_label("GPS simulation").select_option("missing")
    rider.get_by_label("Simulate offline").check()
    rider.get_by_role("button",name="Send demo SOS").click()
    expect(rider.get_by_text("Coordinates unavailable")).to_be_visible()
    expect(rider.locator(".tracking-card .record-top .status")).to_have_text("Pending")
    assert rider.request.get(URL+"/api/incidents").json()==before
    # Restore the app and resume retry using the same local incident.
    record=rider.evaluate("JSON.parse(localStorage.getItem('rescue360.demo.records.v1'))[0]")
    rider.reload()
    expect(rider.locator(".tracking-card .record-top .status")).to_have_text("Sent",timeout=10000)
    records=rider.request.get(URL+"/api/incidents").json()
    assert len(records)==len(before)+1 and any(r["id"]==record["id"] for r in records)
    responder=context.new_page()
    responder.on("pageerror", lambda error:errors.append(str(error)))
    responder.goto(URL+"/#responder")
    expect(responder.locator(".tracking-card .record-top .status")).to_have_text("Sent")
    responder.get_by_role("button",name="Confirm receipt").click()
    expect(responder.locator(".tracking-card .record-top .status")).to_have_text("Received")
    expect(rider.locator(".tracking-card .record-top .status")).to_have_text("Received",timeout=10000)
    responder.get_by_role("button",name="Acknowledge demo alert").click()
    expect(rider.locator(".tracking-card .record-top .status")).to_have_text("Acknowledged",timeout=10000)
    # Screenshot dashboard at desktop and road user on mobile for layout review.
    if os.getenv("SCREENSHOT_DIR"):
        responder.screenshot(path=os.path.join(os.environ["SCREENSHOT_DIR"],"responder.png"),full_page=True)
        rider.screenshot(path=os.path.join(os.environ["SCREENSHOT_DIR"],"rider.png"),full_page=True)
        rider.set_viewport_size({"width":390,"height":844})
        rider.screenshot(path=os.path.join(os.environ["SCREENSHOT_DIR"],"mobile.png"),full_page=True)
        assert rider.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    browser.close()
print("Browser flow passed: normal/pothole, cancellation, offline queue, reload/retry, receipt, acknowledgement.")
