; extends
; My own keyword, next to nvim-treesitter's TODO, NOTE, FIXME and the rest
((tag
  (name) @comment.note @nospell
  ("(" @punctuation.bracket
    (user) @constant
    ")" @punctuation.bracket)?
  ":" @punctuation.delimiter)
  (#eq? @comment.note "SAFETY"))
