// Nothing runs on any page until the toolbar button is clicked.
chrome.action.onClicked.addListener(async tab => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['whyorder.js', 'read.js', 'panel.js'] });
  } catch (e) { // browser pages and the extension store cannot be read
    await chrome.action.setBadgeText({ tabId: tab.id, text: '×' });
  }
});
