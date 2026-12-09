function D = ler_coleta(arquivo)
% LER_COLETA  Lê o CSV exportado pelo app ProPOM Coleta (separador ';', decimal '.').
%
%   D = ler_coleta('propom_coleta_AAAA-MM-DD_HHMMSS.csv')
%
%   Devolve uma struct com um campo por coluna (ver coleta/dicionario_dados.csv):
%   colunas numéricas viram vetores double (vazio -> NaN); as demais, cell de texto.
%
%   Exemplos:
%     D = ler_coleta('propom_coleta.csv');
%     lab   = strcmp(D.local, 'laboratorio');
%     campo = strcmp(D.local, 'campo');
%     ok    = D.flag_exclusao == 0;                 % análise principal
%     mean(D.t_od_media(lab & ok))
%     % pares campo x laboratório do mesmo participante:
%     [cods, ~, g] = unique(D.codigo);
%
%   GNU Octave puro, sem pacotes.
%   © 2026 Rachel Ingrid Pereira da Rocha Jannuzzi. Todos os direitos reservados.

  if nargin < 1
    [f, p] = uigetfile('*.csv', 'CSV exportado pelo ProPOM Coleta');
    if isequal(f, 0), D = []; return; end
    arquivo = fullfile(p, f);
  end

  txt = fileread(arquivo);
  if numel(txt) >= 3 && all(double(txt(1:3)) == [239 187 191]), txt = txt(4:end); end   % BOM UTF-8
  lin = regexp(txt, '\r?\n', 'split');
  lin = lin(~cellfun(@isempty, lin));
  cab = strsplit(lin{1}, ';', 'CollapseDelimiters', false);
  n = numel(lin) - 1;
  M = cell(n, numel(cab));
  for i = 1:n
    v = strsplit(lin{i + 1}, ';', 'CollapseDelimiters', false);
    v(end + 1:numel(cab)) = {''};
    M(i, :) = v(1:numel(cab));
  end

  D = struct();
  for j = 1:numel(cab)
    col = M(:, j);
    num = str2double(col);
    vazio = cellfun(@isempty, col);
    if all(~isnan(num) | vazio)
      num(vazio) = NaN;
      D.(cab{j}) = num;
    else
      D.(cab{j}) = col;
    end
  end
  printf('%d sessões, %d colunas lidas de %s\n', n, numel(cab), arquivo);
end
