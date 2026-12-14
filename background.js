chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: "https://rastreamento.correios.com.br/app/index.php" });
});
