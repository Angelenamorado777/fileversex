export default function Avatar({ user, size = 26 }) {
  const style = { width: size, height: size }
  return user.photo
    ? <img className="avatar" src={user.photo} alt="" style={style} />
    : <span className="avatar" style={style} />
}
