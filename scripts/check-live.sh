#!/usr/bin/env bash
# Проверяет опубликованный сайт так, как его откроет покупатель: без входа и по живым ссылкам.
# Запуск: bash scripts/check-live.sh https://<логин>.github.io/<репозиторий>/
set -euo pipefail

site="${1:?Укажите адрес сайта}"
site="${site%/}/"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fetch() { curl --fail --silent --show-error --location --retry 5 --retry-delay 5 --retry-all-errors --output "$2" "$1"; }

fetch "$site" "$tmp/index.html"
grep -q 'Заявка № 853933' "$tmp/index.html"
echo "Страница открывается без входа"

# Адреса скрипта, стилей и счёта берём из самой страницы, а не пишем вручную.
for path in $(grep -oE '(src|href)="[^"]+\.(js|css|pdf)"' "$tmp/index.html" | cut -d'"' -f2); do
  fetch "$site${path#./}" "$tmp/$(basename "$path")"
  echo "Загружается $path"
done

cmp "$tmp/invoice-demo.pdf" public/invoice-demo.pdf
echo "Скачанный счёт совпадает с файлом в репозитории"
