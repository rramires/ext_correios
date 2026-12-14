# Rastro em Lote

Extensão do Chrome para consultar códigos dos Correios colados do Excel e exportar o histórico visual de cada objeto em PDF.

## Instalação

1. No GitHub, clique em **Code → Download ZIP** e extraia o arquivo. Se já clonou o repositório, use a pasta do clone.
2. Abra `chrome://extensions` no Chrome e ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta que contém `manifest.json`.
4. Clique no ícone **Rastro em Lote** ou recarregue a [página de rastreamento dos Correios](https://rastreamento.correios.com.br/app/index.php). O painel aparece abaixo do formulário oficial.

Se o Chrome corporativo bloquear a instalação sem compactação, a instalação depende da política administrada pela empresa.

## Como usar

1. No Excel, selecione as colunas **Código** e **Nome arquivo** nessa ordem. Cole ambas no mesmo campo. Também é possível colar texto com códigos misturados, inclusive códigos colados uns nos outros. Use a primeira coluna do Excel para um código por linha e a segunda para o nome correspondente.
2. Acima de 20 códigos distintos, o painel avisa e mostra os restantes em um campo que você pode copiar, com os nomes quando disponíveis. Clique em **Consultar objetos** para consultar o primeiro lote e os seguintes em ordem. Se faltar algum nome, escolha **Sim** para usar apenas o código nas linhas sem nome, ou **Não** para voltar ao campo. Se o portal pedir a verificação de segurança, conclua-a na própria página.
3. Clique em **+** para ver o histórico completo. Use **Baixar PDF** na linha recolhida ou **Baixar todos (.zip)** para obter um ZIP com um PDF por linha com histórico. Os detalhes continuam disponíveis como texto na tabela. O PDF reproduz visualmente a linha do tempo e usa páginas adicionais quando necessário.

Exemplo fictício de nome de arquivo: `AA000000001BR - Referência 123 - Carta 456.pdf`. Caracteres incompatíveis com nomes de arquivo viram sublinhados. Se duas linhas gerarem o mesmo nome, o ZIP acrescenta um número às cópias. Objetos sem histórico aparecem na tabela sem arquivo para baixar.

## Dados e dependências

Os nomes da planilha ficam no painel da extensão. Apenas os códigos são preenchidos no formulário oficial. A extensão mantém os resultados na aba aberta e gera os arquivos no navegador. A consulta requer acesso ao site dos Correios, incluindo a verificação que ele próprio usa.

[jsPDF 4.2.1](https://github.com/parallax/jsPDF/releases/tag/v4.2.1) e [fflate 0.8.4](https://www.npmjs.com/package/fflate/v/0.8.4) já estão em `libs/`, com as respectivas licenças. Não é preciso instalar dependências nem carregar bibliotecas de um CDN.

## Histórico de desenvolvimento

O [histórico da conversa com o Codex](docs/conversa.md) reúne o chat usado para criar e atualizar esta extensão. A versão pública usa códigos fictícios e traz capturas com os identificadores, as cidades, as datas, os horários e o endereço da agência ocultados. As próximas conversas sobre alterações serão acrescentadas ao mesmo arquivo.

## Licença

O código da extensão é distribuído sob a [licença MIT](LICENSE).
